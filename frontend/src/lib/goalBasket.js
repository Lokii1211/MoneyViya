import {ledgerDate} from './account'
import {rupees,deadlineFor} from './coach'

const vocabulary=[
  ['Car',/\bcar\b|கார்/i],['Land',/\b(?:land|plot)\b|நிலம்/i],
  ['Home',/\b(?:home|house|flat|apartment|veedu)\b|வீடு/i],
  ['Emergency fund',/\bem(?:er|ere|ereg|erg|erge|erag|ergenc)\w*\s*fund\b|அவசர நிதி/i],
  ['Portfolio',/\b(?:portfolio|investments?)\b|முதலீடு/i],
  ['Bike',/\b(?:bike|motorcycle)\b|பைக்/i],['Laptop',/\blaptop\b/i],
  ['Phone',/\b(?:phone|iphone|mobile)\b/i],['Wedding',/\b(?:wedding|marriage)\b/i],
  ['Trip',/\b(?:trip|travel|holiday|vacation)\b/i],['Education',/\b(?:tuition|college|education)\b/i],
  ['Business',/\bbusiness\b/i],['Gold',/\bgold\b/i]
]
export function splitGoals(message,today=ledgerDate(new Date())){
  if(!message||message.length>1200||!/(plan|target|save|goals?|want|buy|va?anga|venum|irukanum|year.end|months?|திட்ட|வாங்க|சேமி|இலக்கு)/i.test(message))return null
  const found=vocabulary.map(([name,rx])=>({name,index:message.search(rx),target:'',saved:''}))
    .filter(r=>r.index>=0).sort((a,b)=>a.index-b.index)
  if(found.length<2)return null
  const yearEnd=/year[ -]?end|end of (?:the |this )?year|december|வருட இறுதி/i.test(message)
  const months=message.match(/\b(\d+)\s*(?:months?|maasam|masam|மாதம்)/i)
  const deadline=yearEnd?today.slice(0,4)+'-12-31':months?deadlineFor(today,+months[1],'months'):''
  const prices=message.replace(/\d+\s*(months?|weeks?|days?|years?|maasam|masam|மாதம்)|\b20\d\d\b/gi,' ')
    .match(/(?:₹|rs\.?|inr)?\s*\d+(?:,\d+)*(?:\.\d+)?\s*(?:k|thousand|lakhs?|lac|l|crore)?\b/gi)||[]
  const amount=prices.length===1&&!/salary|income|selavu|expense|saved|%|[-−]\s*₹?\d/i.test(message)?rupees(prices[0]):null
  return {kind:'basket',items:found,deadline,amount}
}

export function combinedPlan(items,deadline,today=ledgerDate(new Date())){
  const end=Date.parse(deadline)
  if(!Number.isFinite(end)||deadline<today||!items.length||new Date(end).toISOString().slice(0,10)!==deadline)return null
  const months=(+deadline.slice(0,4)-Number(today.slice(0,4)))*12+Number(deadline.slice(5,7))-Number(today.slice(5,7))+1
  const days=(end-Date.parse(today))/86400000+1
  let left=0
  for(const row of items){
    const target=rupees(row.target),saved=row.saved&&Number(row.saved)!==0?rupees(row.saved):0
    if(!row.name.trim()||!target||saved===null||saved>=target)return null
    left+=Math.round(target*100)-Math.round(saved*100)
  }
  return {left:left/100,daily:Math.ceil(left/days)/100,monthly:Math.ceil(left/months)/100,days,months}
}
