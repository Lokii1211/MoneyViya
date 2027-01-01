"""
Viya — Hybrid RAG retriever (BM25 + Vector, Reciprocal Rank Fusion)
=====================================================================
Shared helper module for chat.py and whatsapp.py. Not a route itself —
the leading underscore excludes it from Vercel's function routing while
still letting sibling files `import _rag`. See docs/AI_AGENTS_RAG_PRD.md
for the full design (this is Phase 1: retrieval over the user's own
transactions/goals/bills; Phase 2 adds news, Phase 3 adds the knowledge
graph walk).

Degrades gracefully: if OPENAI_API_KEY isn't set, hybrid_search() still
returns lexical (full-text search) matches — it just skips the vector half.
"""

import os
import re
import math
from collections import Counter
import json
import urllib.request
import urllib.error
from typing import Callable, NamedTuple
from urllib.parse import quote

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
SUPABASE_URL = os.getenv("VIYA_DB_URL", "").strip().rstrip("/")
SUPABASE_KEY = os.getenv("VIYA_PUBLISHABLE_KEY", "").strip() if os.getenv("VIYA_SERVER_TOKEN") else ""

EMBED_MODEL = "text-embedding-3-small"
EMBED_DIMENSIONS = 1536


def _sb_headers():
    return {"apikey": SUPABASE_KEY, "x-viya-server": os.getenv("VIYA_SERVER_TOKEN", ""), "Content-Type": "application/json"}


def _sb_get(path):
    if not SUPABASE_URL or not SUPABASE_KEY:
        return []
    try:
        req = urllib.request.Request(f"{SUPABASE_URL}/rest/v1/{path}", headers=_sb_headers())
        with urllib.request.urlopen(req, timeout=3) as r:
            return json.loads(r.read()) or []
    except Exception as e:
        print(f"[RAG sb_get] {type(e).__name__}")
        return []


def _sb_patch(table, filt, data):
    if not SUPABASE_URL or not SUPABASE_KEY:
        return None
    try:
        req = urllib.request.Request(
            f"{SUPABASE_URL}/rest/v1/{table}?{filt}",
            data=json.dumps(data).encode(), headers=_sb_headers(), method="PATCH",
        )
        with urllib.request.urlopen(req, timeout=3) as r:
            return json.loads(r.read())
    except Exception as e:
        print(f"[RAG sb_patch] {table}: {e}")
        return None


def _sb_rpc(fn_name, payload):
    if not SUPABASE_URL or not SUPABASE_KEY:
        return []
    try:
        req = urllib.request.Request(
            f"{SUPABASE_URL}/rest/v1/rpc/{fn_name}",
            data=json.dumps(payload).encode(), headers=_sb_headers(), method="POST",
        )
        with urllib.request.urlopen(req, timeout=3) as r:
            return json.loads(r.read()) or []
    except Exception as e:
        print(f"[RAG rpc] {fn_name}: {e}")
        return []


def embed(text):
    """Returns a 1536-dim embedding for `text`, or None if OPENAI_API_KEY is unset or the call fails."""
    if not OPENAI_API_KEY or not text or not text.strip():
        return None
    try:
        body = json.dumps({"model": EMBED_MODEL, "input": text[:8000]}).encode()
        req = urllib.request.Request(
            "https://api.openai.com/v1/embeddings", data=body, method="POST",
            headers={"Authorization": f"Bearer {OPENAI_API_KEY}", "Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=2.5) as r:
            return json.loads(r.read())["data"][0]["embedding"]
    except Exception as e:
        print(f"[RAG embed] {e}")
        return None


class _TableConfig(NamedTuple):
    select: str
    text_fn: Callable[[dict], str]
    match_fn: str
    format_fn: Callable[[dict], str]
    phone_col: str = "phone"  # lending uses user_phone, not phone — see below
    order_col: str = "created_at"  # emails uses received_at instead — see below


# Per-table retrieval config: how to build the embeddable text, which columns
# to fetch, and which SQL match function (see migration) to call for vector search.
TABLE_CONFIG = {
    "transactions": _TableConfig(
        select="id,type,amount,category,description,merchant,created_at",
        text_fn=lambda r: f"{r.get('type','')} {r.get('category','')} {r.get('description') or ''} {r.get('merchant') or ''} amount {r.get('amount','')}",
        match_fn="match_transactions",
        format_fn=lambda r: f"{r.get('type','')}: ₹{r.get('amount',0)} ({r.get('category','')}) {r.get('description') or r.get('merchant') or ''}".strip(),
    ),
    "goals": _TableConfig(
        select="id,name,current_amount,target_amount,deadline",
        text_fn=lambda r: f"goal {r.get('name','')}",
        match_fn="match_goals",
        format_fn=lambda r: f"Goal '{r.get('name','')}': ₹{r.get('current_amount',0)}/₹{r.get('target_amount',0)}" + (f" by {r.get('deadline')}" if r.get('deadline') else ""),
    ),
    "bills_and_dues": _TableConfig(
        select="id,name,bill_type,amount,due_date,status",
        text_fn=lambda r: f"bill {r.get('name','')} {r.get('bill_type','')}",
        match_fn="match_bills",
        format_fn=lambda r: f"Bill '{r.get('name','')}' ({r.get('bill_type','')}): ₹{r.get('amount',0)}, due {r.get('due_date','?')}, {r.get('status','')}",
    ),
    "health_logs": _TableConfig(
        select="id,log_date,steps,water_glasses,sleep_hours,mood,notes",
        text_fn=lambda r: f"mood {r.get('mood','')} {r.get('notes') or ''}",
        match_fn="match_health_logs",
        format_fn=lambda r: f"{r.get('log_date','')}: mood {r.get('mood','')}, {r.get('steps',0)} steps, {r.get('sleep_hours',0)}h sleep" + (f" — {r.get('notes')}" if r.get('notes') else ""),
    ),
    "habits": _TableConfig(
        select="id,name,icon,current_streak,frequency",
        text_fn=lambda r: f"habit {r.get('name','')} {r.get('frequency','')}",
        match_fn="match_habits",
        format_fn=lambda r: f"{r.get('icon','')} '{r.get('name','')}' — {r.get('current_streak',0)}-day streak ({r.get('frequency','daily')})",
    ),
    "meals": _TableConfig(
        select="id,name,meal_type,calories,meal_date",
        text_fn=lambda r: f"meal {r.get('name','')} {r.get('meal_type','')}",
        match_fn="match_meals",
        format_fn=lambda r: f"{r.get('meal_type','meal').title()}: {r.get('name','')} ({r.get('calories',0)} cal) on {r.get('meal_date','')}",
    ),
    "lending": _TableConfig(
        select="id,type,person_name,amount,has_interest,interest_rate,interest_type,due_date,status",
        text_fn=lambda r: f"lending {r.get('person_name','')} {r.get('type','')}",
        match_fn="match_lending",
        format_fn=lambda r: f"{'Lent to' if r.get('type')=='given' else 'Borrowed from'} {r.get('person_name','')}: ₹{r.get('amount',0)}" + (f" at {r.get('interest_rate')}%/{r.get('interest_type','monthly')}" if r.get('has_interest') else "") + f", due {r.get('due_date','?')}, {r.get('status','')}",
        phone_col="user_phone",
    ),
    "investments": _TableConfig(
        select="id,name,investment_type,invested_amount,current_value,is_sip,broker",
        text_fn=lambda r: f"investment {r.get('name','')} {r.get('investment_type','')} {r.get('broker') or ''}",
        match_fn="match_investments",
        format_fn=lambda r: f"{r.get('name','')} ({r.get('investment_type','')}): invested ₹{r.get('invested_amount',0)}, now worth ₹{r.get('current_value',0)}" + (" (SIP)" if r.get('is_sip') else ""),
    ),
    "medicines": _TableConfig(
        select="id,name,dosage,time,frequency,active",
        text_fn=lambda r: f"medicine {r.get('name','')} {r.get('dosage') or ''}",
        match_fn="match_medicines",
        format_fn=lambda r: f"{r.get('name','')}" + (f" ({r.get('dosage')})" if r.get('dosage') else "") + f" — {r.get('frequency','daily')} at {r.get('time','')}",
    ),
    "journal": _TableConfig(
        select="id,entry,mood,created_at",
        text_fn=lambda r: f"journal {r.get('mood') or ''} {r.get('entry','')}",
        match_fn="match_journal",
        format_fn=lambda r: f"[{str(r.get('created_at',''))[:10]}] {('mood: ' + r.get('mood') + ' — ') if r.get('mood') else ''}{r.get('entry','')}",
    ),
    "emails": _TableConfig(
        select="id,from_name,subject,snippet,category,action_required,received_at",
        text_fn=lambda r: f"email {r.get('subject','')} {r.get('from_name') or ''} {r.get('category') or ''}",
        match_fn="match_emails",
        format_fn=lambda r: f"Email from {r.get('from_name') or 'unknown'}: \"{r.get('subject','')}\" ({r.get('category','other')})" + (" — needs action" if r.get('action_required') else ""),
        order_col="received_at",
    ),
}


def backfill_embeddings(phone, table, limit=8):
    """Embeds up to `limit` of this user's rows that don't have one yet. Bounded and cheap enough to call on every chat turn."""
    cfg = TABLE_CONFIG.get(table)
    if not cfg or not OPENAI_API_KEY:
        return
    rows = _sb_get(f"{table}?{cfg.phone_col}=eq.{phone}&embedding=is.null&select={cfg.select}&order={cfg.order_col}.desc&limit={limit}")
    for row in rows:
        vec = embed(cfg.text_fn(row))
        if vec:
            _sb_patch(table, f"id=eq.{row['id']}", {"embedding": vec})


def _lexical_search(phone, table, query, limit):
    cfg = TABLE_CONFIG[table]
    return _sb_get(f"{table}?{cfg.phone_col}=eq.{phone}&fts=plfts.{quote(query)}&select={cfg.select}&limit={limit}")


# Below this cosine similarity, a "match" is noise, not signal — nearest-
# neighbor search always returns *something*, even when nothing in the
# table is actually related to the query. Without this floor, the weakest
# available row still wins and gets presented to the model as "relevant,"
# which is exactly what caused a real bug: a portfolio question pulled in
# unrelated news article entities because they were the closest vectors
# available, not because they were actually close. Empirically, genuinely
# related content with text-embedding-3-small tends to score well above
# this; unrelated content clusters below it.
MIN_SIMILARITY = 0.25


def _vector_search(phone, table, query_embedding, limit):
    if not query_embedding:
        return []
    cfg = TABLE_CONFIG[table]
    rows = _sb_rpc(cfg.match_fn, {"query_embedding": query_embedding, "match_phone": phone, "match_count": limit})
    return [r for r in rows if (r.get("similarity") or 0) >= MIN_SIMILARITY]


def _fuse(lexical, vector, k=60):
    """Reciprocal Rank Fusion — merges two ranked lists into one, deduped by id."""
    scores: dict = {}
    rows_by_id: dict = {}
    for rank, row in enumerate(lexical):
        rid = row.get("id")
        scores[rid] = scores.get(rid, 0) + 1 / (k + rank + 1)
        rows_by_id[rid] = row
    for rank, row in enumerate(vector):
        rid = row.get("id")
        scores[rid] = scores.get(rid, 0) + 1 / (k + rank + 1)
        rows_by_id.setdefault(rid, row)
    ranked_ids = sorted(scores.keys(), key=lambda rid: scores[rid], reverse=True)
    return [rows_by_id[rid] for rid in ranked_ids]


def hybrid_search(phone, query, table, limit=4, exclude_ids=None, query_embedding=None, *, backfill=True):
    """
    Hybrid BM25 + vector retrieval for one table, scoped to a single user.
    Returns a list of raw rows (dicts), ranked by fused relevance.

    `query_embedding`: pass the result of embed_query(message) once per chat
    turn and reuse it across every hybrid_search()/news_search() call for
    that turn. get_context() calls this for up to ~11 tables per message —
    without reusing the embedding, that's up to 11 separate OpenAI calls to
    embed the exact same text. If omitted, this embeds the query itself
    (kept for any other caller), but every call site in chat.py/whatsapp.py
    should pass it explicitly.
    """
    if not phone or not query or not query.strip() or table not in TABLE_CONFIG:
        return []
    try:
        if backfill:
            backfill_embeddings(phone, table)
        query_vec = query_embedding if query_embedding is not None else embed(query)
        keywords = re.sub(r"\b(find|show|search|for|look|up|previous|past|older|history|last|month|week|my|me|in|the|please|from)\b", " ",query,flags=re.I)
        lexical = _lexical_search(phone, table, " ".join(keywords.split()) or query, limit * 2)
        vector = _vector_search(phone, table, query_vec, limit * 2)
        fused = _fuse(lexical, vector)
        if exclude_ids:
            fused = [r for r in fused if r.get("id") not in exclude_ids]
        return fused[:limit]
    except Exception as e:
        print(f"[RAG hybrid_search] {table}: {e}")
        return []


def embed_query(query):
    """Call once per chat turn, pass the result to every hybrid_search()/
    news_search() call for that turn instead of letting each one re-embed
    the same text independently."""
    return embed(query)


def format_matches(table, rows):
    """Formats retrieved rows into short human-readable lines for the LLM prompt."""
    cfg = TABLE_CONFIG.get(table)
    if not cfg or not rows:
        return []
    return [cfg.format_fn(r) for r in rows]


# ── News (Phase 2) — global, not scoped to one user, so it's a separate path
# from the per-user hybrid_search() above rather than reusing TABLE_CONFIG. ──

def news_search(query, limit=3, query_embedding=None):
    """Hybrid BM25 + vector search over news_articles (ingested by cron/market-news.py).
    Pass the same query_embedding used for hybrid_search() calls this turn — see embed_query()."""
    if not query or not query.strip():
        return []
    try:
        query_vec = query_embedding if query_embedding is not None else embed(query)
        lexical = _sb_get(f"news_articles?fts=plfts.{quote(query)}&select=id,title,summary,published_at,tags&order=published_at.desc&limit={limit*2}")
        vector = _vector_search_news(query_vec, limit * 2) if query_vec else []
        return _fuse(lexical, vector)[:limit]
    except Exception as e:
        print(f"[RAG news_search] {e}")
        return []


def _vector_search_news(query_embedding, limit):
    if not query_embedding:
        return []
    rows = _sb_rpc("match_news", {"query_embedding": query_embedding, "match_count": limit})
    # News is a global, unscoped corpus (unlike per-user tables, where if
    # anything matches at all it's usually at least tangentially relevant) —
    # most articles are unrelated to any given question, so hold this one to
    # a stricter floor than MIN_SIMILARITY to avoid the exact bug this was
    # built to prevent (an unrelated stock name getting cited as the user's
    # own holding just because it was the nearest available vector).
    return [r for r in rows if (r.get("similarity") or 0) >= 0.30]


def format_news(rows):
    return [f"{r.get('title','')} — {r.get('summary','')}" for r in rows if r.get("title") or r.get("summary")]


# ── Knowledge base (Phase 10) — curated, vetted financial knowledge we author,
# retrieved via the SAME hybrid path as everything else so advice is grounded
# in OUR corpus, not just the model's parametric knowledge. Global/unscoped
# (not per-user), like news. Works on lexical/BM25 alone the moment the seed
# is loaded; vector search activates once embeddings backfill. ──

def backfill_knowledge_embeddings(limit=8):
    """Embed up to `limit` knowledge_base rows that don't have an embedding
    yet. Global (no phone) twin of backfill_embeddings(); bounded so it's
    cheap to call on a chat turn. No-op without OPENAI_API_KEY — lexical
    retrieval still works in that case."""
    if not OPENAI_API_KEY:
        return
    rows = _sb_get(f"knowledge_base?embedding=is.null&select=id,title,content,tags&limit={limit}")
    for row in rows:
        vec = embed(f"{row.get('title','')} {row.get('content','')} {row.get('tags') or ''}")
        if vec:
            _sb_patch("knowledge_base", f"id=eq.{row['id']}", {"embedding": vec})


def _guide_vectors(query, rows, limit):
    """Rank the small public library with sparse TF-IDF vectors on a cold dense index."""
    def tokens(text):
        return re.findall(r"\w+",text.casefold())
    query_counts=Counter(tokens(query))
    docs=[]
    frequencies=Counter()
    for row in rows:
        title=str(row.get("title") or "")
        tags=" ".join(row.get("tags") or []) if isinstance(row.get("tags"),list) else str(row.get("tags") or "")
        counts=Counter(tokens((title+" ")*4+tags+" "+str(row.get("content") or "")[:800]))
        frequencies.update(counts.keys())
        docs.append((row,counts))
    def unit(counts):
        v={word:(1+math.log(tf))*(1+math.log((1+len(docs))/(1+frequencies[word]))) for word,tf in counts.items()}
        length=math.sqrt(sum(x*x for x in v.values())) or 1
        return {k:x/length for k,x in v.items()}
    q=unit(query_counts)
    ranked=[]
    for row,counts in docs:
        vec=unit(counts)
        score=sum(x*vec.get(k,0) for k,x in q.items())
        if score>=.10:
            ranked.append((score,row))
    return [row for _,row in sorted(ranked,key=lambda item:-item[0])[:limit]]


def knowledge_search(query, limit=3, query_embedding=None, *, backfill=True):
    """Fuse full text and semantic matches, falling back to a sparse guide index."""
    if not query or not query.strip():
        return []
    try:
        if backfill:
            backfill_knowledge_embeddings()
        query_vec = query_embedding if query_embedding is not None else embed(query)
        lexical = _sb_get(f"knowledge_base?fts=plfts.{quote(query)}&select=id,topic,title,content&limit={limit*2}")
        vector = _vector_search_knowledge(query_vec, limit * 2) if query_vec else []
        if not vector:
            rows=_sb_get("knowledge_base?select=id,topic,title,content,tags&limit=80")
            vector=_guide_vectors(query,rows,limit*2)
        return _fuse(lexical, vector)[:limit]
    except Exception as e:
        print(f"[RAG knowledge_search] {type(e).__name__}")
        return []


def _vector_search_knowledge(query_embedding, limit):
    if not query_embedding:
        return []
    rows = _sb_rpc("match_knowledge", {"query_embedding": query_embedding, "match_count": limit})
    # Curated but still a global corpus — most entries are unrelated to any
    # given question, so hold to the same stricter floor as news to avoid
    # surfacing a tangential fact just because it was the nearest vector.
    return [r for r in rows if (r.get("similarity") or 0) >= 0.30]


def format_knowledge(rows):
    return [f"{r.get('title','')}: {r.get('content','')}" for r in rows if r.get("content")]


# ── Knowledge graph (Phase 3) — 1-hop walk over kg_edges, built nightly by
# cron/knowledge-graph.py from the user's own goals/bills/investments. This
# is what lets the agent explain *why*, not just report numbers — e.g. a
# goal stalling because of a competing EMI. ──

def _kg_label(entity):
    """'bill:3f2c...:Home Loan EMI' -> 'Home Loan EMI' (falls back to the raw entity if unlabeled)."""
    parts = entity.split(":", 2)
    return parts[2] if len(parts) == 3 and parts[2] else entity


def kg_walk(phone, entity_prefix, limit=3):
    """1-hop lookup: edges touching `entity_prefix` (e.g. 'goal:123') as either
    subject or object, ranked by weight. Returns (relation, label, weight) tuples."""
    if not phone or not entity_prefix:
        return []
    try:
        pattern = quote(f"{entity_prefix}:*")
        rows = _sb_get(f"kg_edges?user_phone=eq.{phone}&or=(subject.ilike.{pattern},object.ilike.{pattern})&order=weight.desc&limit={limit}")
        out = []
        for r in rows:
            subj, rel, obj = r.get("subject", ""), r.get("relation", ""), r.get("object", "")
            other = obj if subj.startswith(entity_prefix + ":") else subj
            out.append((rel, _kg_label(other), float(r.get("weight") or 0)))
        return out
    except Exception as e:
        print(f"[RAG kg_walk] {e}")
        return []


def format_kg(edges):
    return [f"{rel.replace('_', ' ')} '{label}' (₹{weight:,.0f}/mo)" for rel, label, weight in edges]
