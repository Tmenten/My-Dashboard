const webpush = require('web-push')

// Elke melding draagt een contactadres. Dat van jou hoeft een pushdienst niet te weten.
const CONTACT = 'mailto:noreply@example.com'

// Stuurt meldingen via de pushdienst van het toestel zelf (Apple, Google of Mozilla).
function pushSender(store) {
  const keys = () => {
    if (!store.data.push.keys) store.update({ push: { ...store.data.push, keys: webpush.generateVAPIDKeys() } })
    return store.data.push.keys
  }
  return {
    publicKey: () => keys().publicKey,
    // Geeft false als het toestel geen meldingen meer wil.
    send: async ({ subscription }, notice) => {
      try {
        await webpush.sendNotification(subscription, JSON.stringify(notice), {
          vapidDetails: { subject: CONTACT, ...keys() },
          TTL: 30 * 60, // na een halfuur heeft een herinnering geen zin meer
          urgency: 'high',
          timeout: 15000
        })
        return true
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) return false
        throw error
      }
    }
  }
}

module.exports = { pushSender }
