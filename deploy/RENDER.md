# Host OOPs! on Render: free, no card

Friends open a link and code. They install nothing, and your PC can be off.

You need a free GitHub account and a free Render account.

## 1. Put the project on GitHub

1. At https://github.com/new, create a repository named `oops`. Choose **Private**, and leave every "Add…" option off.
2. In PowerShell or Command Prompt, in the `collab-java-ide` folder, run these one at a time, with your GitHub username in the fourth:

```powershell
git init -b main
```
```powershell
git add .
```
```powershell
git commit -m "First version"
```
```powershell
git remote add origin https://github.com/YOUR-USERNAME/oops.git
```
```powershell
git push -u origin main
```

A browser window asks you to sign in to GitHub the first time.

## 2. Create the site on Render

1. Sign up at https://render.com with your GitHub account.
2. Choose **New > Web Service** and pick your `oops` repository. Allow Render to read it if asked.
3. Set:

| Setting | Value |
| --- | --- |
| Name | `oops-yourname` (this becomes your address) |
| Language | Docker |
| Branch | `main` |
| Instance type | **Free** |
| Dockerfile path (under Advanced) | `./deploy/render.Dockerfile` |
| Environment variable | `ROOM_CODE`, with a secret of your own: 12 or more characters |

4. Choose **Deploy web service**. The first build takes several minutes. It also checks that programs cannot read the site's secrets, and fails if they can.

If Render asks for a card, the instance type is probably not set to Free. Stop there rather than entering one.

## 3. Invite friends

Open `https://oops-yourname.onrender.com`, enter your `ROOM_CODE`, create a room and send friends the link from **Copy link**. They do not need the code.

## 4. Google sign-in and admins (optional)

With this on, everyone signs in with Google before entering, and admins get a **Visitors** tab with the email address of each person who entered the room, and a button to block them. Google charges nothing for it and asks for no card.

1. Open https://console.cloud.google.com/auth/clients, sign in, and create a project named `oops` if asked.
2. If it says the platform is not configured, choose **Get started**: app name `OOPs!`, your email, audience **External**, your email again, then **Create**.
3. Under **Clients**, choose **Create client**, type **Web application**. Under **Authorized JavaScript origins** add your address with no slash at the end, such as `https://oops-yourname.onrender.com`. Leave redirect URIs empty. Create it and copy the **Client ID**, which ends in `.apps.googleusercontent.com`. The client secret is not needed.
4. Under **Branding**, leave the logo empty, because adding one can trigger a review. Set the home page to your address, the privacy policy to your address followed by `/privacy.html`, and add your address without `https://` as an authorized domain. If someone else hosts this, check that the policy in `client/public/privacy.html` is true for them. Save.
5. Under **Audience**, choose **Publish app**. Until then only the test users you list there can sign in.
6. On Render, open your service, then **Environment**, and add:

| Variable | Value |
| --- | --- |
| `GOOGLE_CLIENT_ID` | The client ID |
| `ADMIN_EMAILS` | The Gmail addresses of the admins, separated by commas |
| `SESSION_SECRET` | Choose **Generate**, or 32 or more random characters. Keep it private: whoever has it can pose as an admin |

7. Save. Render restarts the site. Google can take some minutes to accept a new address.

In the **Visitors** tab, admins see who was in the room during the last 7 days and can block an account from every room. The free plan's server forgets both when it sleeps or restarts. To block someone for good, also add their address to a `BLOCKED_EMAILS` variable on Render, separated by commas.

To add or remove an admin, change `ADMIN_EMAILS`. To turn sign-in off, delete `GOOGLE_CLIENT_ID`.

## What to expect on the free plan

- **Waking up takes about a minute.** The site sleeps after 15 minutes without visitors. The first person to open the link waits, then it works normally.
- **Runs are slow.** You get a tenth of a processor, so a small program may take 10 seconds or more to start. One program runs at a time across all rooms. Typing together is not affected.
- **The server forgets files when it sleeps.** Each browser keeps its own copy of the rooms it has opened and puts the files back automatically. If a friend opens a room first and sees no files, they appear once someone who worked there opens it. Clearing browser data or using a private window loses that copy, so keep important code somewhere else too.
- **Do not change `ROOM_CODE` casually.** Links made with the old code stop working after the next sleep.
- **Render allows 750 hours a month,** enough for one site running all the time, and may restart it whenever it likes.

## Safety

Render's free plan cannot give each run its own sandbox. Programs run as a restricted user inside the site's container: they cannot read the access code or saved rooms, and have limits on time, memory, output and processes.

They **can** use the internet from your Render site, and could crash it. So send room links only to people you trust, and never put passwords or private data in a room. If a link gets out, change `ROOM_CODE`, restart the service and make new rooms.

## Update

```powershell
git add .
```
```powershell
git commit -m "Update"
```
```powershell
git push
```

Render rebuilds by itself.
