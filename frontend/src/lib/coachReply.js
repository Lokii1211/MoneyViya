import {renewalQuestion,renewalSummary} from './renewals'
import {ledgerDate} from './account'
import {dayPlan} from './digest'
import {categoryIntent,reportIntent,periodReport} from './periods'
import {getLang} from './i18n'
import {splitGoals} from './goalBasket'
import { api } from './supabase'
import { sessionHeaders } from './account'
import { parseCoach, actionFor, refinePlan } from './coach'
import { viyaFetch } from './platform'
import { homeSummary } from './rhythm'
import { formatINR } from './utils'

async function extract(text,draft){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),6000)
  try{
    const response=await viyaFetch('/api/chat?action=coach',{method:'POST',headers:sessionHeaders(),
      signal:controller.signal,body:JSON.stringify({message:text})})
    if(response.ok)return refinePlan(draft,text,(await response.json()).fields)
  }catch{/* The editable calculator also works without the model. */}
  finally{clearTimeout(timer)}
  return draft
}

export async function coachReply(text,phone,user){
  if(renewalQuestion(text)){
    const ta=getLang()==='ta'
    const s=renewalSummary(await api.billLedger(phone),ledgerDate(new Date()))
    const lines=s.active.length?[(ta?'அடுத்த 7 நாட்கள் ':'Next 7 days ')+formatINR(s.soon),
      (ta?'தாமதம் ':'Overdue ')+formatINR(s.late),
      (ta?'மாத சராசரி ':'Monthly average ')+formatINR(s.month),
      (ta?'வருட மதிப்பீடு ':'Annual estimate ')+formatINR(s.year)]:[ta?'சந்தாக்கள் இன்னும் இல்லை.':'No renewals tracked yet.']
    for(const b of s.active.slice(0,5))lines.push(String(b.name).replace(/[\n\r*]/g,' ')+' · '+formatINR(b.amount)+' · '+(b.due_date||'—'))
    return {reply:lines.join('\n'),renewals:true}
  }
  if(/^(give me my morning briefing|daily brief|morning brief|today's plan|innaiku plan|இன்றைய திட்டம்)[.!? ]*$/i.test(text)){
    const d=dayPlan(await api.home())
    const ta=getLang()==='ta'
    const lines=['**'+(ta?'இன்றைய திட்டம்':'Today’s plan')+' · '+d.date+' IST**',
      (ta?'இன்றைய செலவு ':'Spent today ')+formatINR(d.spent)]
    if(d.left!==null)lines.push((d.left<0?(ta?'வரம்பை மீறியது ':'Over budget '):(ta?'மீதம் ':'Budget left '))+formatINR(Math.abs(d.left)))
    if(d.target)lines.push((ta?'இலக்குகளுக்கு தினமும் ':'Daily pace for dated goals ')+formatINR(d.target))
    if(d.total)lines.push((ta?'பழக்கங்கள் ':'Habits ')+d.done+'/'+d.total)
    for(const b of d.bills)lines.push((b.due_date<d.date?(ta?'தவணை கடந்தது ':'Overdue '):(ta?'இன்று செலுத்த ':'Due today '))+b.name+' · '+formatINR(b.amount))
    for(const r of d.reminders)lines.push(String(r.time||'').slice(0,5)+' · '+r.title)
    return {reply:lines.join('\n')}
  }
  const filter=categoryIntent(text)
  if(filter)return {reply:await periodReport(api,phone,filter.period,getLang(),filter)}
  const period=reportIntent(text)
  if(period)return {reply:await periodReport(api,phone,period,getLang())}
  const basket=splitGoals(text)
  if(basket){
    const tamil=/bro|panu|pann|iruka|kula|vaanga|venum/i.test(text)
    const names=basket.items.map(r=>r.name).join(', ')
    return {draft:basket,reply:tamil?names+' — idhellaam thani goals. '+(basket.amount?formatINR(basket.amount)+' endha goal-ku? Illa ellaathukkum serthaa? ':'Ovvoru goal-kum evlo venum? ')+'Target-um already saved amount-um check pannunga.':names+'. Check which amount belongs to each goal. Confirm each one separately.'}
  }
  let draft=actionFor(text)||parseCoach(text)
  if(!draft)return null
  const tamil=/evlo|evalo|vaanga|vanga|pann|pananum|venum|selavu|maasam|sambalam|vaang|வாங்க|சேமி/i.test(text)
  if(draft.kind==='summary'){
    const home=await api.home()
    if(!Array.isArray(home?.daily)||!home.routine?.today)throw Error()
    const {income,expense,savings}=homeSummary(home)
    return {reply:'**This month · India time**\nIncome '+formatINR(income)+' · Spent '+formatINR(expense)+'\n'+
      (savings<0?'Spending above income: ':'Income minus spending: ')+formatINR(Math.abs(savings))+
      '\nBased on your entries. Goal contributions are tracked separately.'}
  }
  if(draft.kind==='progress'){
    const history=await api.getGoalHistory(phone)
    const goals=history.filter(g=>['active','achieved'].includes(g.status))
    const matches=goals.filter(g=>g.name&&text.toLowerCase().includes(g.name.toLowerCase()))
    const active=goals.filter(g=>g.status==='active')
    draft={...draft,goals,goalId:matches.length===1?matches[0].id:active.length===1&&!draft.amount?active[0].id:null}
    if(!draft.goalId&&goals.length===1&&!draft.amount)draft.goalId=goals[0].id
    return {draft,reply:tamil?'Chinna progress-um count aagum. Goal select panni actual savings update pannalaam.':'Let’s check your next milestone. Record only money you’ve already put aside.'}
  }
  if(draft.kind==='plan'){
    if((!draft.name||!draft.target)&&text.length>10&&!/^plan a purchase$/i.test(text))draft=await extract(text,draft)
    const profile=!draft.income&&Number(user?.monthly_income)>0
    if(profile)draft.income=user.monthly_income
    const missing=!draft.target
      ?(tamil?'Idhoda total price evlo? Chat-la amount mattum sollunga.':'What will it cost? Reply with the price or enter it below.')
      :!draft.count?(tamil?'Ethana naal illa maasam la vaanganum?':'How many days or months do you have?'):''
    return {draft,reply:missing+(missing?' ':'')+(tamil?'Target, evlo save pannirukkeenga, ethana months-nu check pannunga. Monthly selavu kudutha evlo earn pannanum-nu kaatren.':'Check the price, savings and timeline. Add your full monthly costs to see the take-home pay you’d need.')+
      (profile?' I used the income in your profile. Edit it if it changed.':'')}
  }
  if(draft.kind==='entry')return {draft,reply:'Please check this entry before logging it. Nothing has been saved yet.'}
  if(draft.kind==='habit')return {draft,reply:'Make this one small, repeatable step. Track it in Habits and choose a daily check-in.'}
  return {draft,reply:'Pick a time for your daily goals and habits check-in.'}
}
