<img src="assets/icon.png" width="120" alt="My Dashboard icon">

# My Dashboard

[Nederlands](README.md)

A calm place to study and work. You see what matters now, start a focus session and let the app plan your exams, with your calendar, tasks, email and news next to it. As an app on your Mac, or on your own server and then on every device.

![Home on a computer: your day so far, tasks, calendar, month, weather, email and news](docs/computer-en.jpg)

![On an iPhone: Home, the focus screen, the focus page and a study plan](docs/iphone-en.jpg)

## Install on a Mac

1. Install [Node.js](https://nodejs.org/en/download) (the LTS version) if you don't have it yet.
2. Open Terminal and paste this line:

   ```bash
   mkdir -p ~/mijn-dashboard && curl -fsSL https://github.com/Tmenten/My-Dashboard/archive/main.tar.gz | tar xz --strip-components=1 -C ~/mijn-dashboard && cd ~/mijn-dashboard && npm install && npm run app
   ```

The app, called **Mijn Dashboard**, is then in your own Applications folder (`~/Applications`).
Open it with Cmd + space and type "Mijn Dashboard". You no longer need Terminal.

**Updating**: close the app and paste the same line again. Your data stays.

On Windows or Linux: download the project, open a terminal in that folder and run `npm install`, then `npm start`.
This has not been tested on Windows.

## On a Proxmox server, reachable through Tailscale

You need Proxmox 8.2 or newer on a server with an Intel or AMD processor, and a (free) [Tailscale](https://tailscale.com) account with Tailscale on your Mac and phone.

1. Open Proxmox in your browser, click your server on the left and choose **Shell**.
2. Run:

   ```bash
   bash -c "$(curl -fsSL https://raw.githubusercontent.com/Tmenten/My-Dashboard/main/server/proxmox.sh)"
   ```

   This creates a new Debian container and puts the dashboard in it. Existing containers and VMs are left alone.
   If your storage isn't called `local-lvm`, put `OPSLAG=name` in front of the command. The installer speaks Dutch.
3. Along the way a Tailscale link appears. Open it and sign in with your own account. Sometimes a second link follows, to turn on HTTPS.
4. At the end you get the address, such as `https://dashboard.your-network.ts.net`. Open it on a device with Tailscale on.

On your iPhone: open the address in Safari, tap Share and choose **Add to Home Screen**. On your Mac: in Safari, **File > Add to Dock**.

Already have a Debian or Ubuntu server? Run `server/installeer.sh` there as root.

**Moving from your Mac to the server**: in the Mac app, go to Settings, Backup and choose **Save backup**. On the server choose **Restore backup**. Your events, tasks and settings move along. You connect your email again there. After that the Mac app and the server are separate, so use one of them.

**Updating**: run `pct exec NUMBER -- bash /root/installeer.sh` in the Proxmox shell, with the number of the container. Your data stays.

**Who has access**: only the Tailscale account you signed the server in with, on every device signed in with that account. If someone else uses such a device, they can open it too. If you share other devices from your Tailscale network with someone, that does not let them into the dashboard. The dashboard is not on the open internet, and can't be opened from your home network without Tailscale.

## What it does

- **First steps**: the first time you choose your language, set up three things for today and connect what you like. Three short steps, and you can skip them.
- **Now**: the top of Home shows what you're in, how long you're free and which task to do first. One tap and you're working.
- **Plan and close your day**: in the morning you decide what happens to yesterday's leftovers and which three tasks you start with, and you see whether it fits. If you like, those three get a time in your calendar right away, around your events. Running late? One tap moves everything up from now. In the evening you look back, set up tomorrow, and the dashboard goes quiet.
- **Focus**: a session of 25, 50 or 90 minutes, or open-ended. The sun crosses the screen while you work, and a break follows that fits how long you worked. There is noise, rain or wave sound, you tick off steps as you go, and a thought that distracts you gets parked with your tasks. Not in the mood? Start with five minutes. If you stop early, you note where you left off and see that again next time. Email and news stay quiet meanwhile. The timer runs on the server, so your phone and computer show the same one. In the Mac app it runs on your Mac.
- **Exams and deadlines**: enter the date and what you need to know, and you get a study plan: learn each part first, then review it twice more with days in between. The plan works around your events and other exams, keeps to four blocks a day where it can, and tells you when time is short. If something slips or the date changes, it is spread out again. Add a time and room and the exam shows up in your calendar too.
- **Test yourself**: write questions and answers per subject and quiz yourself, in your head or by typing the answer, and the other way round too. What you missed returns tomorrow; what you know returns after more and more days, always before your exam. After a study block you can go straight to your questions about that subject.
- **Progress**: your focus time per day and per subject, with a daily goal you choose. Forgot the timer? Add the time afterwards. No streaks to break.
- **Notifications**: a nudge before an event, at the end of a session or break, and at your own times to plan and close your day. You turn them on per device in Settings, Notifications. On an iPhone that only works when the dashboard is on your Home Screen. They travel encrypted through your device's notification service (Apple, Google or Mozilla). In the Mac app they appear while the app is open.
- **Home**: your own home screen with widgets for your calendar, tasks, exams, email, news and the weather, plus a month view, quick add, notes and links to your own sites. Hold a widget, or choose **Edit Home** at the bottom, to add, move, resize or remove widgets. Your phone and computer each have their own layout.
- **Full pages**: on a computer, the bar at the top opens each part as a full page, with a large month or week calendar, your tasks in columns, the news as cards and your email with a reading pane.
- **Weather**: choose your town in the weather widget. The data comes from [Open-Meteo](https://open-meteo.com/), without an account. That service gets the name you look up, and after that only the location, to about a kilometre.
- **Quick add**: type "dentist tomorrow 2:30pm" and it's in your calendar. Without a time it becomes a task. "Friday", "24 December" "every Monday and Wednesday", "tomorrow evening at 8" and "in 3 days" work too.
- **Calendar**: see your day as a list or by hour, or the whole week. Events can repeat and have a colour, location and note. You can also connect your Google Calendar through its secret iCal address. A connected calendar is read-only. On a computer you drag an event to another day or time, and a task to the hour you want to do it. Such a block stays linked to its task: tick the task off or move it, and your calendar follows.
- **Tasks**: tick off, move to tomorrow or plan them at a time. What you don't finish shows up under today again the next day. On a phone, swipe right for done and left for tomorrow. A task can have steps, and can repeat.
- **Search**: the magnifying glass (or Cmd + K) searches your events, tasks, flashcards, inbox and the news. Type the name of a subject to find everything that belongs to it.
- **Keyboard shortcuts** on a computer: N adds a task, A an event, F opens focus, P plans your day, 1 to 6 pick a section and Cmd + Z undoes your last action. Press ? for the full list.
- **Without a connection**: the dashboard opens right away with what you saw last time. Changes need a connection.
- **Languages**: Dutch and English. The app starts in the language of your device; change it in Settings, Appearance.
- **Customise**: light or dark, colour, background, text size, and which parts you see and in what order. The settings apply to all your devices that use the same server.
- **News**: headlines from Belgian news sites to start with. In Settings you add other sites, remove them, or hide stories about certain topics.
- **Email**: read and answer your inbox from Gmail, iCloud or another service with IMAP. Gmail and iCloud need an app password; Settings explains how to make one. When you open a message it is marked as read, in your other mail apps too. Messages keep their own formatting, without scripts and without the invisible images senders use to see that you opened a mail. Other images can give that away too: in Settings you can have them load only when you ask. You can reply, write a new email, archive and delete. Deleted mail goes to your trash and comes back with one tap. Important mail is at the top, promotions and newsletters are grouped at the bottom. With Gmail the app follows Gmail's own judgement, and you can decide per sender. Spam goes to your spam folder with one tap. You can mark a full inbox as read in one go. On a phone, swipe a mail left to archive it and right to mark it read or unread. Attachments open with one tap, and you can send up to 12 MB per email. You can forward too, attachments included. Mention an attachment you forgot to add and the app tells you. Your last list and newest messages are kept ready in the memory of the app or server, so they open right away; that memory is empty after a restart. Attachments are only fetched when you open them. Outlook.com and Hotmail don't work, because Microsoft turned off signing in with a password.

Everything refreshes every 10 minutes. In Settings, Appearance you can make that 5, 30 or 60 minutes.

## Your data

- **Mac app**: in `~/Library/Application Support/Mijn Dashboard/dashboard.json`. Your email password is encrypted with a key from your Mac's keychain.
- **Server**: in `/var/lib/mijn-dashboard`. Your email password is encrypted with a key in the same folder, `geheim.key`. Anyone with full access to your server or to a backup of the container can therefore read it.
- **On your phone or in your browser** (server version): your latest calendar, tasks, settings, news and weather stay on the device, so the dashboard opens without a connection. Your email does not.

## Development

The code and its comments are in Dutch. `npm start` builds and starts the app, `npm test` runs the tests, `npm run server` starts the server version on http://127.0.0.1:3000. The full list of commands and folders is in the [Dutch README](README.md#ontwikkelen).

## Licence

MIT, see [LICENSE](LICENSE).
