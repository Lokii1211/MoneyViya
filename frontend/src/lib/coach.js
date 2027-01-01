import { ledgerDate, validAmount } from './account'
import { formatINR } from './utils'
import { goalPlan } from './rhythm'

const day = 86400000
const cents = n => Math.round(Number(n)*100)
const unit = {k:1000,thousand:1000,lakh:100000,lakhs:100000,lac:100000,l:100000,crore:10000000}
export function rupees(value){
  const m=String(value??'').trim().toLowerCase().match(/^(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d{1,2})?)\s*(k|thousand|lakh[s]?|lac|l|crore)?$/)
  if(!m || (m[1].includes(',') && !/^\d{1,3}(?:(?:,\d{2})*,\d{3}|(?:,\d{3})+)(?:\.\d+)?$/.test(m[1])))return null
  const num=cents(m[1].replaceAll(',',''))*(unit[m[2]]||1)/100
  return validAmount(num)?num:null
}

export function deadlineFor(start,count,period){
  if(!Number.isInteger(count)||count<=0||count>3650)return ''
  const d=new Date(start+'T00:00:00Z')
  if(!Number.isFinite(+d))return ''
  if(period==='days')return new Date(+d+(count-1)*day).toISOString().slice(0,10)
  if(period!=='months'||count>120)return ''
  const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+count+1,0))
  const next=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+count,Math.min(d.getUTCDate(),last.getUTCDate())))
  // The day before the next period starts, including today's instalment.
  return new Date(+next-day).toISOString().slice(0,10)
}

export function forecast(fields,today=ledgerDate(new Date())){
  const target=rupees(fields.target)
  const saved=fields.saved && Number(fields.saved)!==0?rupees(fields.saved):0
  const cost=String(fields.cost??'').trim()
  const monthlyCost=cost==='0'?0:rupees(cost)
  const income=rupees(fields.income)
  const count=Number(fields.count)
  const deadline=deadlineFor(today,count,fields.period)
  if(!target||saved===null||saved>=target||!deadline||
      (cost && monthlyCost===null)||(fields.income && !income))return null
  const left=cents(target)-cents(saved)
  const days=(Date.parse(deadline)-Date.parse(today))/day+1
  const perDay=Math.ceil(left/days)/100
  const monthly=fields.period==='months'?Math.ceil(left/count):null
  const need=monthly!==null && monthlyCost!==null?monthly+cents(monthlyCost):null
  const gap=need!==null && income?need-cents(income):null
  const capacity=income && monthlyCost!==null?cents(income)-cents(monthlyCost):0
  return {target,saved,deadline,days,remaining:left/100,perDay,
    monthly:monthly===null?null:monthly/100,need:need===null?null:need/100,
    gap:gap===null?null:gap/100,alternative:gap>0 && capacity>0?Math.ceil(left/capacity):null}
}

const timePattern=/\b(\d{1,2})(?::([0-5]\d))?\s*([ap]m)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/i
export function remindTime(text){
  const m=text.match(timePattern)
  if(!m)return ''
  if(m[1] && (+m[1]>12||+m[1]<1))return ''
  const hour=m[4]!==undefined?+m[4]:+m[1]%12+(m[3].toLowerCase()==='pm'?12:0)
  return String(hour).padStart(2,'0')+':'+(m[2]||m[5]||'00')
}
const amountPattern=/(?:₹|rs\.?|inr)?\s*\d+(?:,\d+)*(?:\.\d+)?\s*(?:k|thousand|lakhs?|lac|l|crore)?\b/gi
const durationPattern=/\b(\d+)\s*(months?|mos?|maasam|masam|maasathula|days?|naal|weeks?|years?|மாதம்|நாள்)/i
const verbs=/\b(save|saving|savings|plan|goal[s]?|target|buy|afford|want|purchase|need|earn|vaanga\w*|vanga\w*|venum|se[mv]i\w*|evlo|evalo|salary|income|selavu|budget|monthly|motivate|streak)\b|வாங்க|சேமி|சம்பள|இலக்கு|எவ்வளவு/i
const progress=/\b(progress|track my|status|how far|show (?:my )?goals?|view (?:all )?goals?|motivate|add money to goal|check goals?|goal update|evlo save pan(?:nen|iten))\b|முன்னேற்றம்/i
const spent=/\b(spent|paid|bought|selavu pannen|spend pannen|vaangiten|vangiten|vaanginen)\b/i
const earned=/\b(earned|received|got paid|income credited|salary credited|income received|salary vandhuchu|sambathichen)\b/i
const hypothetical=/\?|\b(will|if|could|should|would|did|can|might|how|when|what|don't|not|never|didn't|already|plan|planning|budget|save|vaanganum|vanganum|venum|pannanum|evlo|evalo|tomorrow|yesterday|last|next|cancel|delete|undo|edit|change)\b/i
const common=/\b(bike|scooter|car|laptop|iphone|phone|mobile|rent|trip|travel|holiday|college|education|camera|house|home|wedding|emergency fund|tuition|fees|gold|vacation|course|school|business|cycle)\b/i
const labelPatterns=[
 ['income',/\b(?:salary|monthly income|income|i earn|earning|sambalam)\b\s*(?:is|of|:|=)?\s*$/i],
 ['cost',/\b(?:expenses?|spending|bills|cost of living|selavu|spend)\b\s*(?:is|are|of|:|=)?\s*$/i],
 ['saved',/\b(?:already saved|saved|already have|set aside)\b\s*(?:is|:|=)?\s*$/i]
]
// Capture a stated item even when the network is unavailable. Skip ambiguous clauses.
function purchaseName(text){
  const clause=text.split(/(?:\bva?anga\w*|வாங்க)/i,1)[0]
  if(clause===text)return ''
  const item=clause.replace(durationPattern,' ').replace(amountPattern,' ').split(/[,;.!?]/).pop()
    .replace(/\b(?:naan|nan|na|enaku|enakku|oru|in|within|la|ku|for|worth|rs|inr)\b|எனக்கு|ஒரு/gi,' ')
    .replace(/\s+/g,' ').trim()
  if(!/^[\p{L}\p{M}][\p{L}\p{M} '-]{1,45}$/u.test(item)||/\b(?:salary|income|expenses?|selavu|saved|save|and|or|evlo|evalo|need|want|enna|ithu)\b/i.test(item))return ''
  return item
}
const trailingLabels=[
  ['income',/^\s*(?:monthly\s+)?(?:salary|income|sambalam|சம்பளம்)(?=\s|[,?.]|$)/i],
  ['cost',/^\s*(?:monthly\s+)?(?:expenses?|selavu|செலவு)(?=\s|[,?.]|$)/i],
  ['saved',/^\s*(?:already saved|saved|save panniten)(?=\s|[,?.]|$)/i]
]
export function parseCoach(message,goals=[]){
  const text=message.trim()
  if(!text||text.length>600)return null
  const time=remindTime(text)
  const reminder=/remind|notify|notification|nyabaga|நினை/i.test(text)
  const duration=text.match(durationPattern)
  const stripped=text.replace(timePattern,' ').replace(durationPattern,' ')
  const amounts=[...stripped.matchAll(amountPattern)]
  const matching=goals.filter(g=>g.status==='active'&&g.name&&text.toLowerCase().includes(g.name.toLowerCase()))
  const actual=/\b(saved|contribute|contributed|put aside|add|set aside|save pannen|save panniten)\b/i.test(text)
  const single=amounts.length===1 && !/[-−]\s*(?:₹\s*)?\d|\d\s*%/.test(stripped)?rupees(amounts[0][0]):null
  const clear=!hypothetical.test(text.replace(/\bsave (?:pannen|panniten)\b/gi,'saved'))&&!duration&&!reminder
  if(/^(?:give me my )?(?:daily brief|morning briefing|monthly summary)$/i.test(text))return {kind:'summary'}
  if(actual&&clear&&single&&(matching.length||/\b(goal|saved|contribute|save pannen|save panniten)\b/i.test(text))){
    return {kind:'progress',amount:single,goalId:matching.length===1?matching[0].id:null}
  }
  if(clear&&single&&(!/monthly|every month|per month|expenses|last month/i.test(text))&&(spent.test(text)!==earned.test(text))){
    const income=earned.test(text)
    const category=income?(/salary/i.test(text)?'Salary':'Income'):/food|tea|lunch|dinner|breakfast|coffee/i.test(text)?'Food':/bus|train|petrol|auto|taxi/i.test(text)?'Transport':'Other'
    return {kind:'entry',income,category,amount:single,note:text.slice(0,100)}
  }
  if(progress.test(text)||/^(?:my )?goals?\??$/i.test(text))return {kind:'progress'}
  if(reminder && /daily|every day|everyday|dhina|goal|save|saving|check.in|தினமும்/i.test(text) && !amounts.length)return {kind:'reminder',time}
  if(/\b(how much (?:have i |did i )?(?:earned|spent|saved|earn|spend|save) (?:this month|today so far)|how much (?:have i |did i )(?:earned|spent|saved|earn|spend|save)|this month.s? (?:income|expenses|savings)|my money summary|daily brief|morning briefing|evlo (?:earn|spend) pannen)\b/i.test(text))return {kind:'summary'}
  if(!verbs.test(text)&&!duration){
    if(earned.test(text)||spent.test(text))return {kind:'summary'}
    return null
  }
  if(/\b(?:spent|paid|bought|received|earned)\b/i.test(text)&&!duration&&!/save|goal|buy|plan|want|afford/i.test(text))return {kind:'summary'}
  const period=duration&&/day|naal|நாள்|week/i.test(duration[2])?'days':'months'
  const count=duration?+duration[1]*(/week/i.test(duration[2])?7:/year/i.test(duration[2])?12:1):''
  let name=purchaseName(text)||text.match(common)?.[0] || ''
  const explicit=text.match(/(?:create goal:?|save for|saving for|want to buy|buy a|buy an|buy)\s+([a-z][a-z ']{1,34}?)(?=\s+(?:in|by|for|within|worth|costs?)\b|\s*[₹\d,?.]|$)/i)
  if(explicit)name=explicit[1].trim().replace(/^an? /i,'')
  const draft={kind:'plan',name:name?name[0].toUpperCase()+name.slice(1):'',target:'',cost:'',income:'',saved:'',count,period,time}
  const unlabeled=[]
  // Read suffixes from the right. In "Bike 60k salary 30k" salary goes
  // with 30k, but "30k salary 22k selavu" has two suffixes.
  const suffixes=[]
  for(let i=amounts.length-1;i>=0;i--){
    const m=amounts[i]
    const end=m.index+m[0].length
    const span=stripped.slice(end,amounts[i+1]?.index)
    const prefix=stripped.slice(i?amounts[i-1].index+amounts[i-1][0].length:0,m.index)
    const prefixOnly=labelPatterns.some(([,rx])=>rx.test(prefix)) && (i===0||/[,;:]/.test(prefix))
    if(prefixOnly)continue
    for(const [key,rx] of trailingLabels){
      const suffix=span.match(rx)?.[0]
      if(!suffix)continue
      if(amounts[i+1] && span.trim()===suffix.trim() && !suffixes[i+1])break
      suffixes[i]={key,end:end+suffix.length}
      break
    }
  }
  for(const [index,m] of amounts.entries()){
    const num=rupees(m[0])
    if(!num)continue
    const prefix=stripped.slice(suffixes[index-1]?.end??0,m.index)
    const label=suffixes[index]?.key||labelPatterns.find(([,rx])=>rx.test(prefix))?.[0]
    if(label)draft[label]=num
    else unlabeled.push(num)
  }
  if(unlabeled.length===1&&!/[-−]\s*(?:₹\s*)?\d|\d\s*%|\d{4}-\d\d-\d\d/.test(stripped))draft.target=unlabeled[0]
  return draft
}

export function encouragement(g){
  const {percent,remaining,days,perDay}=goalPlan(g)
  if(!remaining)return 'You reached your goal. Take a moment to celebrate!'
  const next=[25,50,75,100].find(n=>n>percent)
  const gap=(Math.ceil(cents(g.target_amount)*next/100)-cents(g.current_amount))/100
  const pace=days>0?formatINR(perDay)+' a day from today. ':days<=0&&days!==null?'Choose a new date. Your savings still count. ':''
  return pace+formatINR(gap)+' to reach '+next+'%.'
}

export function actionFor(text){
  const task=text.match(/^(?:i want to|i need to|i will|start|build a habit to|create habit:?|remind me to|daily|every day)\s+(.+)/i)
  const daily=/\b(daily|every day|everyday|habit|dhina\w*)\b/i.test(text)
  if(!daily || spent.test(text) || earned.test(text) || /^(daily brief|give me my daily brief|daily reminder|remind me daily|daily check.in)/i.test(text)||verbs.test(text) || /\b(done|did|finished|completed|cancel|delete|stop|yesterday)\b|\?/i.test(text))return null
  const title=(task?.[1]||text).replace(timePattern,'').replace(/\b(every day|daily|everyday|at|dhina\w*|remind me|reminder|please|pannanum)\b/gi,' ').replace(/\s+/g,' ').trim()
  return {kind:title.length>2?'habit':'reminder',name:title.slice(0,60),time:remindTime(text)}
}

// An assistant suggestion is never a database command. Accept only amounts in the message.
export function refinePlan(draft,message,suggestion){
  if(!suggestion || draft.kind!=='plan')return draft
  const out={...draft}
  const values=[...message.replace(timePattern,' ').replace(durationPattern,' ').matchAll(amountPattern)].map(m=>rupees(m[0])).filter(Boolean)
  if(!out.name && typeof suggestion.name==='string' && suggestion.name.trim().length>=2 && suggestion.name.length<=46 &&
     message.toLowerCase().includes(suggestion.name.trim().toLowerCase()) && !/[<>₹\d]/.test(suggestion.name))out.name=suggestion.name.trim()
  for(const key of ['income','cost','saved','target']){
    const v=rupees(suggestion[key])
    if(!out[key] && v && values.includes(v) && !['target','income','cost','saved'].some(k=>out[k]===v))out[key]=v
  }
  return out
}

export function calendarInvite(time,now=new Date()){
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Choose a time first.')
  const when=new Date(now)
  const [h,m]=time.split(':').map(Number)
  when.setHours(h,m,0,0)
  if(+when<=+now)when.setDate(when.getDate()+1)
  const date=[when.getFullYear(),String(when.getMonth()+1).padStart(2,'0'),String(when.getDate()).padStart(2,'0')].join('')
  const stamp=now.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Viya//Check in//EN','BEGIN:VEVENT',
    'UID:daily-check@heyviya.vercel.app','DTSTAMP:'+stamp,'DTSTART:'+date+'T'+time.replace(':','')+'00',
    'DURATION:PT5M','RRULE:FREQ=DAILY','SUMMARY:Viya daily check-in','DESCRIPTION:Review your goals and daily habits.',
    'URL:https://heyviya.vercel.app/chat','BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:Viya daily check-in',
    'END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
}

export function monthlyRoom(income,cost){
  const take=rupees(income)
  const outgo=String(cost)==='0'?0:rupees(cost)
  if(take===null||outgo===null)return null
  return (cents(take)-cents(outgo))/100
}

// Only continue the latest open draft. Each reply must specify exactly one field.
export function continuePlan(previous,message){
  if(previous?.kind!=='plan'||!message||message.length>90)return null
  const text=message.trim()
  const price=rupees(text)
  if(price&&!previous.target)return {...previous,target:price}
  const duration=text.match(durationPattern)
  if(duration&&!text.replace(durationPattern,'').replace(/^(?:in|within|for|la)\s*$/i,'').trim()){
    const d=parseCoach(text)
    if(d?.count)return {...previous,count:d.count,period:d.period}
  }
  const part=text.match(/^(salary|income|sambalam|selavu|expenses?|already saved|price|target|cost)\s*(?:is|:|=)?\s*(.+)$/i)
  if(!part)return null
  const amount=rupees(part[2])
  if(!amount)return null
  const key=/salary|income|sambalam/i.test(part[1])?'income':/selavu|expense/i.test(part[1])?'cost':/saved/i.test(part[1])?'saved':'target'
  return {...previous,[key]:amount}
}
