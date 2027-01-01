import {validAmount} from './account'

export function person(row,phone){
  const incoming=row.member_phone===phone
  const other=incoming?row.owner_phone:row.member_phone
  const family=row.connection_type==='family'||(row.relation&&row.relation.toLowerCase()!=='friend')
  return {phone:other,name:(family?'Family':'Friend')+' •'+other.slice(-4),relation:row.relation,incoming,family:!!family}
}

// Largest remainder method. Stable ties go to the first selected person.
export function allocate(amount,members){
  if(!validAmount(amount)||!members.length)return {}
  const total=Math.round(amount*100)
  const shares=members.reduce((n,m)=>n+m.shares,0)
  const rows=members.map(m=>({key:m.key,base:Math.floor(total*m.shares/shares),rem:(total*m.shares)%shares}))
  const extras=total-rows.reduce((n,r)=>n+r.base,0)
  return Object.fromEntries(rows.sort((a,b)=>b.rem-a.rem).map((r,i)=>[r.key,(r.base+Number(i<extras))/100]))
}
