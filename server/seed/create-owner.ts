/** Creates the first owner account, or resets its password: npm run create-owner -- you@example.com "Your Name" */
import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { User } from '../src/models/index.js'
import { hashPassword, randomToken } from '../src/utils/crypto.js'

const [email, name = 'Owner'] = process.argv.slice(2)
if (!email?.includes('@')) throw new Error('Usage: npm run create-owner -- you@example.com "Your Name"')
if (!env.MONGODB_URI) throw new Error('Set MONGODB_URI in .env first')
await mongoose.connect(env.MONGODB_URI)
await User.createIndexes()
const password = process.env.OWNER_PASSWORD || randomToken(12)
await User.findOneAndUpdate(
  { email: email.toLowerCase() },
  { $set: { passwordHash: await hashPassword(password), role: 'owner', isActive: true, twoFactorEnabled: false, sessions: [] }, $setOnInsert: { name } },
  { upsert: true },
)
console.log(`Owner account ready.\n  Email:    ${email.toLowerCase()}\n  Password: ${password}\nSign in at ${env.CLIENT_URL[0]}/admin and change the password in Account.`)
await mongoose.disconnect()
