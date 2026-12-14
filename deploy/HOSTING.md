# Host OOPs! for free

When you finish, friends open a link, type a name and start coding. They install nothing, and your PC can be off.

You need about an hour, and a credit or debit card: Oracle uses it to verify you when you sign up.

## 1. Create the server (Oracle Cloud)

1. Sign up at https://www.oracle.com/cloud/free/. Choose the **home region** closest to you; it cannot be changed later.
2. Go to **Compute > Instances > Create instance** and set:
   - **Image:** Canonical Ubuntu 24.04
   - **Shape:** Ampere, `VM.Standard.A1.Flex`, with **2 OCPUs and 12 GB** of memory
   - **Networking:** a new virtual cloud network with a **public IPv4 address**
   - **SSH keys:** generate a key pair and **download the private key**. You cannot download it again.
3. Create it, then note its **public IP address**.

> **Staying free:** check the current limits on Oracle's [Always Free page](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm) first. Oracle reduced them in 2026, and older guides still suggest 4 OCPUs and 24 GB. Only choose shapes marked "Always Free-eligible".

If you see "Out of capacity", try another availability domain, or try again later. This is common with the free servers.

## 2. Open the web ports

In the instance's page, open its **subnet**, then its **security list**, and choose **Add ingress rules**. Add one rule for each port, **80** and **443**:

- Source CIDR `0.0.0.0/0`
- IP protocol TCP
- Destination port `80` (then `443`)

Leave the existing rule for port 22; you use it to log in.

## 3. Get a free address (DuckDNS)

1. Sign in at https://www.duckdns.org.
2. Add a name, for example `oops-yourname`.
3. Put the server's public IP in **current ip** and choose **update ip**.

Your site will be at `https://oops-yourname.duckdns.org`.

## 4. Install OOPs!

In PowerShell on your PC, in the folder that contains `collab-java-ide`. Change the three values first:

```powershell
$key = "$HOME\Downloads\your-key-file.key"; $ip = "203.0.113.10"; $site = "oops-yourname.duckdns.org"
```

Pack the project:

```powershell
tar -czf oops.tgz --exclude node_modules --exclude dist --exclude data collab-java-ide
```

Copy it to the server (type `yes` if asked to trust the server):

```powershell
scp -i $key oops.tgz "ubuntu@${ip}:"
```

Install it:

```powershell
ssh -i $key "ubuntu@$ip" "tar -xzf oops.tgz && bash collab-java-ide/deploy/setup.sh $site"
```

The script installs Docker and the gVisor sandbox, **tests that the sandbox holds**, and only then starts the site with HTTPS. At the end it prints your address and your **access code**.

## 5. Invite friends

Open your address, enter the access code, create a room, and send friends the link from **Copy link**.

- The access code is only for creating rooms. Keep it to yourself.
- A room link works like a key: anyone who has it can edit and run code in that room. Do not post it publicly.

## Looking after it

**Update:** run the three commands in step 4 again. Rooms and the access code are kept.

**See the access code again:**

```powershell
ssh -i $key "ubuntu@$ip" "cat collab-java-ide/deploy/.env"
```

**See what is wrong:**

```powershell
ssh -i $key "ubuntu@$ip" "sudo docker compose -f collab-java-ide/deploy/compose.yml logs --tail 100"
```

**If the site goes down after a quiet week:** Oracle may stop free servers that look idle. Start the instance again from Oracle's console; OOPs! starts with it. If its public IP changed, update it at DuckDNS.

**Keep nothing else on this server.** The web app can control Docker there, so treat the whole machine as belonging to OOPs!. Copy code you care about somewhere else too, since nothing is backed up.
