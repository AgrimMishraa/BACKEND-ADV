import { Worker } from "bullmq";
import Redis from "ioredis";
import sendEmail from "./lib/sendEmail.js";

const connection=new Redis("redis://localhost:6379",{
    maxRetriesPerRequest:null
})
// yeh worker hai jo ki emailQueue me job ko process karega aur email bhejega, aur ye background me chalega aur api response time ko kam karega.
// synatax inska ha pehle queue ka naam, dusre me job ka naam aur tisre me job ka data aur chauthe me connection object radis url ke sath aur maxRetriesPerRequest ko null kar diya hai taki agar redis down ho jaye to bhi job ko retry na kare aur error throw kare.
const worker=new Worker("emailQueue",async (job)=>{
console.log("job started")    
const email=job.data.email// ye job ka data hai jo ki email bhejne ke liye use hoga, ye data job ko add karte waqt diya gaya tha.
await sendEmail(email)
console.log("job completed")
},{connection})//ye connection object hai jo ki redis url ke sath hai aur maxRetriesPerRequest ko null kar diya hai taki agar redis down ho jaye to bhi job ko retry na kare aur error throw kare.

// we have to run worker.js alag se run karna padega taki ye background me chale aur api response time ko kam kare, aur ye worker.js file ko run karne ke liye terminal me jaake node level2/phase1/worker.js command run karna padega.