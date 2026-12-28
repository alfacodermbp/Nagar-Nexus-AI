"""Use production browser bundle, temporary demo SQLite and a Commons clip. Run from repo root."""

import os, sys, subprocess, tempfile, shutil, time
from pathlib import Path
import httpx

root = Path.cwd()
with tempfile.TemporaryDirectory() as temp:
    clip = Path(temp) / "camera.y4m"
    subprocess.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-i",
            "ml/datasets/raw/Garbage.webm",
            "-t",
            "10",
            "-vf",
            "scale=640:360,fps=25",
            "-pix_fmt",
            "yuv420p",
            str(clip),
        ],
        check=True,
    )
    env = {
        **os.environ,
        "APP_ENV": "demo",
        "GEMINI_API_KEY": "",
        "NAGAR_DB": str(Path(temp) / "test.db"),
        "ALLOWED_ORIGINS": "http://127.0.0.1:3056",
        "SKY_TEST_CAMERA": str(clip),
    }
    web = root / "apps/web"
    api = subprocess.Popen(
        [
            sys.executable,
            "-c",
            "import scripts.camera_server,uvicorn;uvicorn.run('main:app',host='127.0.0.1',port=8056,log_level='warning')",
        ],
        env=env,
    )
    ui = subprocess.Popen(
        [
            shutil.which("node"),
            "node_modules/next/dist/bin/next",
            "start",
            "-H",
            "127.0.0.1",
            "-p",
            "3056",
        ],
        cwd=web,
        env=env,
        stdout=subprocess.DEVNULL,
    )
    try:
        for _ in range(60):
            if api.poll() != None or ui.poll() != None:
                raise RuntimeError("Server stopped")
            try:
                if httpx.get("http://127.0.0.1:8056/api/v1/health").is_success:
                    break
            except httpx.RequestError:
                pass
            time.sleep(0.5)
        subprocess.run(
            [
                shutil.which("node"),
                "-e",
                """
const {chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+process.env.SKY_TEST_CAMERA]})
 try{
 const p=await b.newPage({viewport:{width:390,height:900}})
 const click=name=>p.getByRole('button',{name,exact:true}).first().click()
 await p.route('http://127.0.0.1:8000/**',async r=>r.fulfill({response:await r.fetch({url:r.request().url().replace(':8000',':8056')})}))
 await p.goto('http://127.0.0.1:3056')
 for(const s of ['Launch demo','Officer','Command Center','Drone Intelligence'])await click(s)
 await p.getByLabel('Inspection source').selectOption('Webcam')
 await p.getByLabel('Analysis mode').selectOption('local')
 await click('Start analysis')
 await p.locator('.captureReview').waitFor()
 await click('Stop analysis')
 await p.locator('.skyDesk').screenshot({path:'../../.vercel/realcapture.png'})
 await p.locator('.captureReview select').last().selectOption('KN-206')
 await click('Send for officer review')
 await p.getByRole('button',{name:'Link evidence'}).waitFor()
 console.log('Local camera → crop → review passed')
 await p.unrouteAll({behavior:'wait'})
 }finally{await b.close()}
})().catch(e=>{console.error(e.name);process.exitCode=1})
""",
            ],
            cwd=web,
            env=env,
            timeout=90,
            check=True,
        )
    finally:
        for proc in [api, ui]:
            proc.terminate()
            proc.wait(timeout=12)
