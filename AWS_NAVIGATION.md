# AWS Navigation — how to check on everything

A live reference for finding/checking/operating the deployed SmartStock stack. For the story of how
it got built, see `AWS_DEPLOYMENT.md` instead — this file is "what do I run to check X," not history.

## Quick reference

| What | Value |
|---|---|
| AWS account | `158202615269` |
| Region | `eu-north-1` (Stockholm) |
| CLI profile | `smartstock` (use `--profile smartstock --region eu-north-1` on every `aws` command) |
| EC2 instance ID | `i-03affccc3d48e85b9` |
| Instance type | `t3.small` |
| SSH key | `~/.ssh/smartstock-ec2-key.pem`, user `ubuntu` |Z
| Code on instance | `~/SmartStock` |
| Admin login | `admin@smartstock.com` / `<value of DEMO_ADMIN_PASSWORD, or the built-in demo default in backend/db/seed.js>` |

**Public IP and both tunnel URLs are NOT in this table on purpose — they change.** See below for
how to look each one up right now.

## Is the site actually up right now?

The instance's public IP changes every time it's stopped and started, so don't assume the last one
you had is still correct.

```bash
# 1. Get the current public IP
aws ec2 describe-instances --instance-ids i-03affccc3d48e85b9 --profile smartstock --region eu-north-1 \
  --query "Reservations[0].Instances[0].PublicIpAddress" --output text

# 2. SSH in with that IP
ssh -i ~/.ssh/smartstock-ec2-key.pem ubuntu@<PUBLIC_IP>

# 3. On the instance, get the current public tunnel URL (Quick Tunnel URLs change on every restart)
sudo journalctl -u smartstock-tunnel --no-pager | grep -A1 "trycloudflare.com" | tail -2
```

That URL is the real, live, public site address. Open it in a browser to confirm.

## Is the Ollama/Atlas connection up right now?

This runs on the **local PC**, not AWS. Check locally:

```powershell
# Is cloudflared even running?
Get-Process cloudflared -ErrorAction SilentlyContinue
```

```bash
# What's the current tunnel URL? (check the log file from when it was started)
cat /tmp/ollama-tunnel.log | grep -A1 "trycloudflare.com" | tail -2
```

If the URL shown there doesn't match what's in the EC2 backend's `.env` (`ASSISTANT_SERVICE_URL`),
Atlas will silently fall back to the keyword-matcher instead of erroring loudly — see "If Atlas
seems dumb" below.

## Checking all three app services on the instance

```bash
ssh -i ~/.ssh/smartstock-ec2-key.pem ubuntu@<PUBLIC_IP> << 'EOF'
sudo systemctl status smartstock-backend smartstock-ai smartstock-tunnel --no-pager
curl -s http://localhost:4000/api/health
curl -s http://localhost:8000/health
EOF
```

(`smartstock-assistant` was intentionally stopped/disabled on the instance — Atlas's real service
now runs on the local PC and is reached via tunnel, not on EC2. Its absence being "inactive" is
expected, not a problem.)

Individual service logs: `sudo journalctl -u smartstock-backend -n 50 --no-pager` (swap the unit
name for `smartstock-ai` or `smartstock-tunnel` as needed).

## Checking costs / making sure nothing else is running

This is the exact sweep used earlier to find and stop a forgotten instance — worth re-running
periodically, not just once.

```bash
# Current month's cost breakdown by service
aws ce get-cost-and-usage --profile smartstock --region eu-north-1 \
  --time-period Start=<YYYY-MM-01>,End=<TODAY> --granularity MONTHLY --metrics "UnblendedCost" \
  --group-by Type=DIMENSION,Key=SERVICE

# Sweep every region this account can reach for EC2/RDS/NAT/load-balancers/EBS/SageMaker
# (the 18-region list below excludes regions this account isn't opted into — no need to check those)
for r in ap-south-1 il-central-1 ca-central-1 eu-central-1 us-west-1 us-west-2 eu-north-1 \
         eu-west-3 eu-west-2 eu-west-1 ap-northeast-3 ap-northeast-2 ap-northeast-1 sa-east-1 \
         ap-southeast-1 ap-southeast-2 us-east-1 us-east-2; do
  EC2=$(aws ec2 describe-instances --profile smartstock --region "$r" \
    --query 'length(Reservations[].Instances[?State.Name!=`terminated`])' --output text 2>/dev/null)
  echo "$r: EC2=$EC2"
done
```

You should see exactly **one** running EC2 instance total (`i-03affccc3d48e85b9`, in `eu-north-1`).
Anything else showing up is unexpected and worth investigating.

Also check the **Billing → Credits** page in the AWS Console directly (console-only, not
CLI-visible) for the authoritative view of the remaining balance — this account's "Free plan"
credit system doesn't map perfectly onto `aws ce` queries.

## Stopping / starting the instance (cost control)

```bash
# Stop (no compute billing while stopped — a small EBS storage fee continues)
aws ec2 stop-instances --instance-ids i-03affccc3d48e85b9 --profile smartstock --region eu-north-1

# Start again later
aws ec2 start-instances --instance-ids i-03affccc3d48e85b9 --profile smartstock --region eu-north-1
```

After starting, **re-fetch the public IP** (see "Is the site actually up" above) — it changes every
time. The Cloudflare Tunnel systemd service starts automatically on boot and will get a **new**
random public URL too — check it with the `journalctl` command above after the instance is back up,
since the old URL from before the stop no longer works.

**If SSH times out after starting the instance**, it's very likely your home IP has changed since
the security group rule was last set — this happened in practice, not just in theory. Fix:

```bash
MY_IP=$(curl -s https://checkip.amazonaws.com)
SG_ID=sg-0b788f6c565dab234
# Find and revoke whatever the current rule's CIDR is, then authorize the new one
aws ec2 describe-security-group-rules --filters Name=group-id,Values=$SG_ID \
  --profile smartstock --region eu-north-1 --query "SecurityGroupRules[?IsEgress==\`false\`].SecurityGroupRuleId" --output text
aws ec2 authorize-security-group-ingress --group-id $SG_ID --protocol tcp --port 22 \
  --cidr "$MY_IP/32" --profile smartstock --region eu-north-1
# (then revoke the stale rule using the ID from the describe command above, or just leave both —
# a second SSH-only rule for an old IP isn't a real security risk, just clutter)
```

## Resizing (if `t3.small` ever feels tight)

```bash
aws ec2 stop-instances --instance-ids i-03affccc3d48e85b9 --profile smartstock --region eu-north-1
aws ec2 modify-instance-attribute --instance-id i-03affccc3d48e85b9 --instance-type t3.medium \
  --profile smartstock --region eu-north-1
aws ec2 start-instances --instance-ids i-03affccc3d48e85b9 --profile smartstock --region eu-north-1
```

Same EBS volume, same data — no rebuild needed. Public IP still changes (see above).

## Updating deployed code

`~/SmartStock` on the instance is a real git checkout tracking `origin/main`, pulling over SSH via
a **read-only deploy key** (`~/.ssh/smartstock_deploy_key` on the instance, added as a Deploy Key
on the GitHub repo — see `AWS_DEPLOYMENT.md` Step 4 for how that was set up). Every code update is
just:

```bash
ssh -i ~/.ssh/smartstock-ec2-key.pem ubuntu@<PUBLIC_IP> "cd ~/SmartStock && git pull"

# Then, only for whichever side actually changed:
ssh ... "cd ~/SmartStock/backend && npm install && sudo systemctl restart smartstock-backend"
ssh ... "cd ~/SmartStock/vite-app && npm install && npm run build && sudo systemctl restart smartstock-backend"
ssh ... "cd ~/SmartStock/ai_training/ai-service && venv/bin/pip install -r requirements.txt && sudo systemctl restart smartstock-ai"
```

`npm install`/`pip install` only need re-running when `package.json`/`requirements.txt` actually
changed — skip them for a plain code-only change and just restart the service. The old tar+scp
method (no `.git`, one-time transfer) still works as an emergency fallback if the deploy key is
ever revoked, but shouldn't be needed day-to-day anymore.

**One-time caveat hit during setup**: the instance's git history originally came from a Windows
`tar`, so every tracked file had CRLF line endings vs git's LF — `git status` showed the entire
tree as "modified" (pure line-ending noise, not real content changes, confirmed via `git diff`
showing every line as an identical remove+re-add). Fixed once with `git checkout -- .` to snap the
whole working tree back to the index's canonical LF form. Shouldn't recur — everything from here on
arrives via `git pull`, which already writes LF.

## If Atlas seems dumb (using the keyword-matcher instead of the real LLM)

This fails silently by design — Atlas never errors, it just gets less capable. Check, in order:

1. Is `cloudflared` still running on the local PC? (`Get-Process cloudflared`)
2. Has its tunnel URL changed since the EC2 backend's `.env` was last updated? Compare the two:
   ```bash
   cat /tmp/ollama-tunnel.log | grep trycloudflare  # current real URL
   ssh -i ~/.ssh/smartstock-ec2-key.pem ubuntu@<PUBLIC_IP> "grep ASSISTANT_SERVICE_URL ~/SmartStock/backend/.env"  # what EC2 thinks it is
   ```
   If they don't match, update `.env` on the instance and `sudo systemctl restart smartstock-backend`.
3. Is Ollama itself running locally? (`curl http://localhost:11434/api/tags`)
4. Is the local `assistant-service` running? (`curl http://localhost:8100/health`)

## AWS Console (for anything not covered above)

Log in at [console.aws.amazon.com](https://console.aws.amazon.com) — region selector top-right
should be set to **Stockholm (eu-north-1)** or you won't see this instance.

- **EC2 → Instances**: visual status, launch time, stop/start/terminate buttons.
- **EC2 → Security Groups**: `smartstock-sg` — if your home IP changes, SSH will stop working until
  the inbound rule's CIDR is updated to match.
- **Billing and Cost Management → Credits**: authoritative remaining balance.
- **IAM → Users → smartstock-deploy**: the permissions this all runs under.

## Full teardown (if this project is ever fully done and you want to stop paying anything)

```bash
aws ec2 terminate-instances --instance-ids i-03affccc3d48e85b9 --profile smartstock --region eu-north-1
aws ec2 delete-security-group --group-id sg-0b788f6c565dab234 --profile smartstock --region eu-north-1
aws ec2 delete-key-pair --key-name smartstock-ec2-key --profile smartstock --region eu-north-1
```

This is irreversible — the SQLite database on the instance (any data since deployment) is gone with
it. Back up `~/SmartStock/backend/db/smartstock.db` via `scp` first if anything on the live site is
worth keeping.
