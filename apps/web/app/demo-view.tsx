"use client";
import {useState} from "react";
export default function DemoView({close}:{close:()=>void}){
 const [role,setRole]=useState("Citizen");
 const [status,setStatus]=useState("Submitted");
 const next:Record<string,string>={Submitted:"Under review","Under review":"Assigned",Assigned:"In progress","In progress":"Completed",Completed:"Resolved"};
 return <section className="guestDesk stack"><div className="between"><h1>Demo workspace</h1><button className="outline" onClick={close}>Exit demo</button></div>
 <label>Demo role<select value={role} onChange={e=>setRole(e.target.value)}>{["Citizen","Municipal Officer","Field Worker","Government Administrator"].map(r=><option key={r}>{r}</option>)}</select></label>
 <article className="panel stack"><h2>KN-DEMO-001 · Road litter</h2><p>Market road, Kanpur</p><strong>{status}</strong>
 <p>{({"Citizen":"Track the cleanup.","Municipal Officer":"Review and assign the issue.","Field Worker":"Complete the assigned cleanup.","Government Administrator":"Review the case status."} as Record<string,string>)[role]}</p>
 {next[status]&&role!=="Government Administrator"&&<button className="primary" onClick={()=>setStatus(next[status])}>Simulate next step</button>}
 <button className="outline" onClick={()=>setStatus("Submitted")}>Reset sample</button></article>
 <small>Sample data · Changes stay in this tab.</small></section>
}
