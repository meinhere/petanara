import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
const server = spawn('npm', ['run','preview','--','--host','127.0.0.1','--port','4174'], { stdio: 'ignore' })
await new Promise(r => setTimeout(r, 2500))
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome' })
const page = await browser.newPage({ viewport: { width: 390, height: 758 } })
await page.goto('http://127.0.0.1:4174/')
await page.waitForTimeout(1200)
await page.evaluate(async () => {
  const legacy = { schemaVersion: 6, project: { judul:'Uji', projectTitle:'Uji', genre:'Romansa', logline:'x', tema:'x', targetPembaca:'x', aturanDunia:'x', lokasi:['A','B'], characters:[{id:'a',nama:'Arka',peran:'protagonis',keinginan:'',kebutuhan:'',luka:'',kebohongan:'',relasi:'',catatan:''}], plotBeats:{}, outline:[{id:'bab-1',judul:'Bab 1',isi:'',content:{doc:null,text:Array(1500).fill('kata').join(' ')},status:'draft',targetKata:1000,revisionChecks:{}}], scenes:[], manuscript:{targetBab1Kata:500}, revision:{checks:{},notes:{}}, exports:[], covers:{front:null,back:null,spine:null}, storyGraph:{nodes:[],edges:[],dismissedSources:[],dismissedEdges:[]} }, completed:[], celebrationSeen:true, updatedAt:new Date().toISOString() }
  await new Promise((resolve,reject)=>{ const req=indexedDB.open('petanara',2); req.onsuccess=()=>{const db=req.result; const tx=db.transaction('project','readwrite'); tx.objectStore('project').delete('library'); tx.objectStore('project').put(legacy,'current'); tx.oncomplete=()=>{db.close();resolve()}; tx.onerror=()=>reject(tx.error)}; req.onerror=()=>reject(req.error) })
  localStorage.removeItem('petanara-json-backup')
  localStorage.setItem('petanara-mode','2d')
})
await page.reload()
await page.getByRole('button', { name: 'Jangan tampilkan lagi hari ini' }).waitFor({ timeout: 10000 })
await page.locator('.backup-banner').screenshot({ path: 'verification/pengingat-backup-mobile.png' })
await browser.close(); server.kill()
console.log('shot ok')
