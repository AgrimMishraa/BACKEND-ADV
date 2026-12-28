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
    return res.status(200).json({ message: `hello from ${process.env.SERVER_NAME}` })
})
//server name is server1, server2, server3. so when we hit the endpoint /create or /get or /get-with-redis, it will be load balanced between these servers by nginx. so if we hit the endpoint /create, it will be handled by server1, then next time it will be handled by server2 and then server3 and then again server1 and so on. this is how load balancing works.

app.post("/create", async (req, res) => {

    const { name, email, password } = req.body
    await redis.del("user:all")
    const user = await User.create({
        name, email, password
    })

    await emailQueue.add("send-email",{email})

    return res.json(user)
})

app.get("/get",rateLimitter,async (req, res) => {

    const user = await User.find({})

    return res.json(user)
})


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

app.post("/send-otp", async (req, res) => {
    const { email } = req.body

    const otp = Math.floor(100000 + Math.random() * 900000).toString()
    await redis.set(`otp:${email}`, otp, "EX",30 )

    return res.json({ otp })

})
app.post("/verify-otp", async (req, res) => {
    const { email, otp } = req.body

    const cachedOtp = await redis.get(`otp:${email}`)
    if (!cachedOtp) {
        return res.status(400).json({ "message": "otp not found or has been expired" })
    }

    if (cachedOtp != otp) {
        return res.status(400).json({ "message": "incorrect otp" })
    }

    await redis.del(`otp:${email}`)
    return res.json({ message: "otp verified" })

})







app.listen(port, () => {
    connectDb()
    console.log(`server started ${port}`)
})


//without redis --- 64ms