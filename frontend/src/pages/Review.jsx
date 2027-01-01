import {useState} from 'react'
import WeeklyReport from './WeeklyReport'
import Report from './Report'
import {tr} from '../lib/i18n'

export default function Review(){
  const [weekly,setWeekly]=useState(true)
  return <>
    <div className="dg-tabs" style={{margin:'16px 16px 0'}}>
      <button aria-pressed={weekly} onClick={()=>setWeekly(true)}>{tr('Weekly')}</button>
      <button aria-pressed={!weekly} onClick={()=>setWeekly(false)}>{tr('Monthly')}</button>
    </div>
    {weekly?<WeeklyReport/>:<Report/>}
  </>
}
