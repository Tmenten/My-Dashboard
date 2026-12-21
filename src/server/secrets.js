const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

// Versleutelt met een sleutel in een apart bestand dat alleen de server mag lezen.
function fileSecrets(folder) {
  const file = path.join(folder, 'geheim.key')
  fs.mkdirSync(folder, { recursive: true })
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32), { mode: 0o600 })
  const key = fs.readFileSync(file)

  return {
    available: () => true,
    encrypt: text => {
      const iv = crypto.randomBytes(12)
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
      const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()])
      return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')
    },
    decrypt: secret => {
      const data = Buffer.from(secret, 'base64')
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
      decipher.setAuthTag(data.subarray(12, 28))
      return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8')
    }
  }
}

module.exports = { fileSecrets }
