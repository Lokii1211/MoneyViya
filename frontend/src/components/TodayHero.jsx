import {useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {ArrowUpRight, Users} from 'lucide-react'
import {shareInvite,challengeInvite} from '../lib/rhythm'
import {tr,getLang} from '../lib/i18n'
import './TodayHero.css'

const titles={en:['What’s','next?'],ta:['அடுத்து','என்ன?'],hi:['अब','क्या?'],te:['తర్వాత','ఏంటి?'],kn:['ಮುಂದೆ','ಏನು?']}
export default function TodayHero({remaining,goal}){
  const nav=useNavigate()
  const [link,show]=useState('')
  const title=titles[getLang()]||titles.en
  async function share(){
    try{show(await shareInvite(challengeInvite()))}
    catch(e){if(e.name!=='AbortError')show(challengeInvite().url)}
  }
  return <section className="today-scene" aria-label={tr('Daily check-in')}>
    <div className="coin-orbit" aria-hidden="true">
      <div className="viya-coin">{Array.from({length:9},(_,i)=><i key={i} style={{transform:'translateZ('+i+'px)'}}/>)}
        <b>₹</b></div>
    </div>
    <h2>{title.map((word,i)=><span key={i}>{word} </span>)}</h2>
    <button className="next-task" onClick={()=>nav(remaining<0?'/expenses':goal?'/goals':'/chat')}>
      {tr(remaining<0?'Expenses':goal?'My goals':'Plan a purchase')} <ArrowUpRight size={17}/>
    </button>
    <div className="today-glass">
      <button onClick={()=>nav('/chat')}>{tr('Ask Viya')} <ArrowUpRight size={16}/></button>
      <button onClick={share}><Users size={15}/>{tr('Invite a friend')}</button>
    </div>
    {link&&<input aria-label="Challenge invitation" readOnly value={link} onFocus={e=>e.target.select()}/>}
  </section>
}
