// Capture only the isolated judge flow. Run from the repository root after the web build.
import {createRequire} from "node:module";
import {spawn,spawnSync} from "node:child_process";
import {writeFileSync,mkdirSync} from "node:fs";
import path from "node:path";
const root=process.cwd(),web=path.resolve("apps/web"),dir=path.resolve(".vercel/walkthrough");
mkdirSync(dir,{recursive:true});
const {chromium}=createRequire(path.join(web,"package.json"))("playwright");
const url="http://127.0.0.1:3022";
const api=spawn(path.resolve(".venv/Scripts/python.exe"),["-m","uvicorn","main:app","--app-dir","services/api","--port","8022"],{windowsHide:true,stdio:"ignore",env:{...process.env,APP_ENV:"demo",NAGAR_DB:path.join(dir,"tour.db"),GEMINI_API_KEY:"",ALLOWED_ORIGINS:url}});
const ui=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3022"],{cwd:web,windowsHide:true,stdio:"ignore"});
let b;
try{
 for(const location of [url,"http://127.0.0.1:8022/api/v1/health"]){
 for(let i=0;i<60;i++){if(await fetch(location).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,500))}
 }
 b=await chromium.launch({channel:"chrome"});
 const size={width:1440,height:900},ctx=await b.newContext({viewport:size,recordVideo:{dir,size}}),p=await ctx.newPage(),vid=p.video();
 p.setDefaultTimeout(15000);
 await p.route("http://127.0.0.1:8000/**",r=>r.continue({url:r.request().url().replace(":8000",":8022")}));
 const start=Date.now(),chapters=[];
 const click=name=>p.getByRole("button",{name,exact:true}).first().click();
 async function chapter(text,delay=4800,selector){
  if(selector)await p.locator(selector).first().evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  chapters.push([(Date.now()-start)/1000,text]);console.log(text);
  await p.waitForTimeout(delay);
 }
 await p.goto(url);await p.getByText("29 road closures",{exact:true}).waitFor();
 await chapter("01    KANPUR   /   One missed pickup can become a blocked drain and a closed road.");
 await p.getByLabel("Rainfall",{exact:true}).fill("0");
 await chapter("GIS   /   Change rainfall to compare modeled access on the Kanpur street map.",3600);
 await click("Launch demo");await click("Try keypad");await click("Start simulated call");await click("2");
 await chapter("02    SETU   /   A simulated Hindi or English call lets residents report without a smartphone.",4500,".pad");
 for(const digit of "13314205191"){await p.locator(".pad").getByRole("button",{name:digit,exact:true}).click();await p.waitForTimeout(140)}
 await p.getByText(/Save your reference/).waitFor();
 await chapter("GRIEVANCE   /   A drain report now has a reference for tracking and confirmation.",3800);
 await click("2 / officer");await click("Command Center");await p.getByText("ARRIVALS AT").waitFor();
 await chapter("03    TRANSIT   /   Simulated vehicles share a map with stops and service forecasts.",4100,".opGrid");
 await click("Check road access");await p.getByText(/Modeled waterlogging/).waitFor();
 await chapter("ACCESS   /   Test a rainfall scenario before proposing a diversion.",3700);
 await click("Drone Intelligence");await click("Run simulation");await click("Enable sound");
 await chapter("04    SKY   /   A Python mission clock drives the simulated drone. Sound requires permission.",3700,".skyDesk");
 await click("Start analysis");
 await chapter("INFERENCE   /   A trained patch classifier checks sampled frames of a synthetic red can.",4200,".skyDesk");
 await p.getByRole("button",{name:"Link evidence"}).waitFor();
 await chapter("REVIEW   /   Three matches create one alert. The camera area is approximate.",4800,".skyDesk");
 await click("Stop analysis");await click("Acknowledge hazard");await click("Link evidence");
 await p.getByText(/matches · Approved/).waitFor();
 await chapter("EVIDENCE   /   Only an officer-approved crop reaches the case. No automatic dispatch.",4000,".skyDesk");
 await click("Pause simulation");await p.getByLabel("Mission replay").fill("10");
 await chapter("TELEMETRY   /   Replay stored GPS, battery, altitude and ground speed.",4500,'[aria-label="Mission replay"]');
 await click("Citizen Grievances");await p.getByText("IVR",{exact:true}).waitFor();
 await chapter("05    SIGNAL   /   Compare report channels, case status and response times.",4600,".opTitle");
 await click("Alert Center");
 await chapter("ALERTS   /   Follow each issue from acknowledgment through investigation and resolution.",4000,".opTitle");
 await click("FutureLab");await p.getByText("Scenario inputs").click();await p.getByLabel(/Prioritize cases/).check();await p.getByText("Scenario inputs").click();
 await click("Compare plans");await p.getByText("Equity",{exact:true}).first().waitFor({state:"attached"});await click("Compare");
 await chapter("06    FUTURELAB   /   Compare cleanup plans with approved findings included in the scenario.",5300);
 await click("CityGraph");await click("Build CityGraph");await p.getByText(/synthetic Kanpur grid/).first().waitFor();
 await chapter("CITYGRAPH   /   Trace links between collection points, drains and modeled road access.",4400);
 await click("3 / worker");await p.locator("aside button").filter({hasText:"KN-201"}).first().click();
 await chapter("07    CLEAN   /   The field team sees assigned work and can queue changes offline.",4900);
 await click("1 / citizen");await p.locator("aside button").filter({hasText:"KN-203"}).first().click();
 await chapter("CONFIRMATION   /   In a second sample case, the resident can verify or dispute cleanup.",4600);
 await click("4 / admin");await click("Admin");await p.getByText("Fleet availability").waitFor();
 await chapter("ADMIN   /   Fleet decisions and role changes stay inside this isolated demo.",4000);
 await click("End guide");await p.getByText("29 road closures",{exact:true}).waitFor();
 await chapter("TRY IT   /   nagar-nexus-ai.vercel.app     •     Launch demo     •     Four roles, no login",5400);
 const duration=(Date.now()-start)/1000;
 await ctx.close();
 const speed=139/duration;
 const ts=t=>new Date(Math.floor(t*1000)).toISOString().slice(11,23).replace(".",",");
 const srt=chapters.map(([t,text],i)=>[i+1,ts((i?t:0)*speed)+" --> "+ts((chapters[i+1]?.[0]||duration)*speed),text,""].join("\n")).join("\n");
 writeFileSync(path.join(dir,"tour.srt"),srt);
 const result=spawnSync("ffmpeg",["-loglevel","error","-y","-i",await vid.path(),"-vf","setpts="+speed+"*PTS,fps=20,pad=1440:1000:0:0:color=0x0b2931,subtitles=tour.srt:force_style='Fontname=Arial,Fontsize=7,PrimaryColour=&H00E6F7FF,Outline=0,Shadow=0,MarginV=10,Alignment=2'","-c:v","libx264","-threads","4","-crf","23","-preset","veryfast","-pix_fmt","yuv420p","-movflags","+faststart",path.join(root,"apps/web/public/ps04-tour.mp4")],{cwd:dir,windowsHide:true,stdio:"inherit"});
 if(result.status)throw Error("Encoding failed")
}finally{await b?.close();api.kill();ui.kill()}
