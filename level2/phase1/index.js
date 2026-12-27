import dotenv from "dotenv"
import express from "express"
import Redis from "ioredis"
import connectDb from "./lib/db.js"
import rateLimitter from "./middleware/ratelimit.js"
import User from "./model/user.model.js"
import emailQueue from "./queue.js"
dotenv.config()

const port = process.env.PORT || 5000

const app = express()

export const redis = new Redis(process.env.REDIS_URL)


app.use(express.json())
app.get("/", (req, res) => {
    return res.status(200).json({ message: "hello from redis" })
})

app.post("/create", async (req, res) => {

    const { name, email, password } = req.body
    // ye line is used to delete the cache of all users when a new user is created, so that the next time we fetch all users, we get the updated list from the database and store it in redis again.

    await redis.del("user:all")
    const user = await User.create({
        name, email, password
    })
    // await sendmail() // this is for sending email without using bullmq and redis queue, but now we are using bullmq and redis queue for sending email in background so that the api response time is less and user can get the response quickly.
    await emailQueue.add("send-email",{email})// ye job ka naam ha 

    return res.json(user)
})

app.get("/get",rateLimitter,async (req, res) => {

    const user = await User.find({})

    return res.json(user)
})

// just api fetch from redis if data is present in redis otherwise fetch from db and store in redis

app.get("/get-with-redis", async (req, res) => {
    const cached = await redis.get("user:all")

    if (cached) {
        const user = JSON.parse(cached)
        return res.json(user)
    }

    const user = await User.find({})
    await redis.set("user:all", JSON.stringify(user))

    return res.json(user)
})

// ye api is used to fetch a single user from redis if present otherwise fetch from db and store in redis and ye otp fetch hai jo ki user ke email ke sath store hoga redis me aur 30 sec ke liye valid hoga and agar user ne otp verify kar diya to redis se delete ho jayega and agar user ne otp verify nahi kiya to 30 sec ke baad otp expire ho jayega and agar user ne galat otp dala to bhi redis me se delete nahi hoga and user ko error message milega ki incorrect otp

// otp generation and verification using redis

app.post("/send-otp", async (req, res) => {
    const { email } = req.body

    const otp = Math.floor(100000 + Math.random() * 900000).toString()
    await redis.set(`otp:${email}`, otp, "EX",30 )

    return res.json({ otp })

})
// otp verification
app.post("/verify-otp", async (req, res) => {
    const { email, otp } = req.body

    const cachedOtp = await redis.get(`otp:${email}`)
    if (!cachedOtp) {
        return res.status(400).json({ "message": "otp not found or has been expired" })
    }

    if (cachedOtp != otp) {
        return res.status(400).json({ "message": "incorrect otp" })
    }
// this is the auto delet e of otp from redis after successful verification
    await redis.del(`otp:${email}`)
    return res.json({ message: "otp verified" })

})







app.listen(port, () => {
    connectDb()
    console.log(`server started ${port}`)
})


//without redis --- 64ms