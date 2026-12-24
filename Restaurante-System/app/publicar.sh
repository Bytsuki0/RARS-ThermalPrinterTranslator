#!/bin/bash
# First publication: database in Supabase, website in Cloudflare, printing on this
# notebook. Safe to run again. Later changes to the website: npm run deploy
#
#   bash publicar.sh [reference ID of the Supabase project] [e-mail of the user]
#
# Before running it, in https://supabase.com/dashboard:
#   1. Create a project (region: South America, São Paulo).
#   2. Authentication > Users > Add user: the restaurant's e-mail and password,
#      with "Auto Confirm User" checked.
#   3. Authentication > Sign In / Providers: turn off "Allow new users to sign up".
# And in https://dash.cloudflare.com: create the account and, under "Workers & Pages",
# choose the name of its workers.dev address.
set -euo pipefail
umask 077
supabase() { npx -y supabase@3.8.0 "$@"; }
cd "$(dirname "$0")"
bridge=$(cd ../../Printer-System/bridge && pwd)
settings=$HOME/.config/restaurante/bridge.env
secrets=$(mktemp)
trap 'rm -f "$secrets"' EXIT
step() { printf '\n== %s\n' "$1"; }

step "Checking the code"
npm install --no-fund --no-audit
npm run -s check > /dev/null
npm test -s

step "Signing in to Cloudflare"
npx cf auth whoami | grep -q '"authenticated": true' || npx cf auth login

step "Signing in to Supabase"
supabase projects list > /dev/null 2>&1 || supabase login

step "Database"
ref=${1:-}
[ -n "$ref" ] || supabase projects list
[ -n "$ref" ] || read -rp "Reference ID of the restaurant's project (20 letters, in the list above): " ref
[[ $ref =~ ^[a-z]{20}$ ]] || { echo "That is not a reference ID." >&2; exit 1; }
# Without --remote it would only change a database on this computer.
supabase db push --remote="$ref"
export SUPABASE_URL=https://$ref.supabase.co

step "Settings of the website"
# Asks Supabase with the key. It goes through stdin, so that it does not show in the
# process list.
ask_supabase() {
    printf 'header = "apikey: %s"\n' "$SUPABASE_SECRET_KEY" | curl -s -m 15 -K - "$@"
}
echo "Open https://supabase.com/dashboard/project/$ref/settings/api-keys"
echo "Under \"Secret keys\", use the copy button of the key. Paste here with Ctrl+Shift+V."
while :; do
    read -rsp "Secret key (it will not show): " SUPABASE_SECRET_KEY; echo
    SUPABASE_SECRET_KEY=${SUPABASE_SECRET_KEY//[[:space:]]/}
    case $SUPABASE_SECRET_KEY in
        "") echo "Nothing was pasted. Try again."; continue ;;
        sb_publishable_*) echo "That is the publishable key. Copy the one under \"Secret keys\"."; continue ;;
        eyJ*) echo "That is an old kind of key. Use the tab \"Publishable and secret API keys\"."; continue ;;
        sb_secret_*[!A-Za-z0-9_-]*) echo "The key is partly hidden. Use its copy button."; continue ;;
        sb_secret_*) ;;
        *) echo "That is not a secret key: it starts with sb_secret_. Got ${#SUPABASE_SECRET_KEY} characters of something else."; continue ;;
    esac
    status=$(ask_supabase -o /dev/null -w '%{http_code}' "$SUPABASE_URL/rest/v1/" || true)
    [ "$status" = 200 ] && break
    echo "Supabase answered $status to this key instead of 200. Is it from this project?"
done
echo "The key works."

RESTAURANTE_EMAIL=${2:-}
while :; do
    [ -n "$RESTAURANTE_EMAIL" ] || read -rp "The e-mail of the user you created in Supabase: " RESTAURANTE_EMAIL
    found=$(ask_supabase "$SUPABASE_URL/auth/v1/admin/users?per_page=1000" | EMAIL=$RESTAURANTE_EMAIL node -e '
        const users = JSON.parse(require("fs").readFileSync(0, "utf8")).users
        const user = users.find((u) => u.email === process.env.EMAIL.trim().toLowerCase())
        console.log(!user ? "missing" : user.email_confirmed_at ? "ok" : "unconfirmed")' || true)
    [ "$found" = ok ] && break
    case $found in
        missing) echo "This project has no user $RESTAURANTE_EMAIL." ;;
        unconfirmed) echo "$RESTAURANTE_EMAIL exists but is not confirmed. Delete it and add it again with \"Auto Confirm User\"." ;;
        *) echo "Could not read the users from Supabase." ;;
    esac
    echo "Users: https://supabase.com/dashboard/project/$ref/auth/users"
    read -rp "Fix it there, then type the e-mail again: " RESTAURANTE_EMAIL
done
echo "The user exists."
# Kept between runs, so that the notebook and the website always agree.
IMPRESSORA_TOKEN=$(sed -n 's/^IMPRESSORA_TOKEN=//p' "$settings" 2>/dev/null || true)
[ -n "$IMPRESSORA_TOKEN" ] || IMPRESSORA_TOKEN=$(openssl rand -hex 32)
export SUPABASE_SECRET_KEY RESTAURANTE_EMAIL IMPRESSORA_TOKEN
node -e 'const n = ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "RESTAURANTE_EMAIL", "IMPRESSORA_TOKEN"]
  console.log(JSON.stringify(Object.fromEntries(n.map((k) => [k, process.env[k].trim()]))))' > "$secrets"

step "Publishing the website"
npx vite build
until output=$(npx cf deploy --prebuilt --secrets-file "$secrets" 2>&1 | tee /dev/stderr); do
    grep -q 'register a workers.dev subdomain' <<< "$output" || exit 1
    echo "Open the workers/onboarding address above and choose a name."
    read -rp "Then press Enter here to continue: "
done
site=$(grep -oE 'https://[a-zA-Z0-9.-]+\.workers\.dev' <<< "$output" | head -1 || true)
[ -n "$site" ] || read -rp "Address of the website shown above: " site
site=${site%/}

step "Checking website, database and token together"
for try in 1 2 3 4 5 6 7 8 9 10; do
    # The token goes through stdin, so that it does not show in the process list.
    status=$(printf 'header = "Authorization: Bearer %s"\n' "$IMPRESSORA_TOKEN" |
        curl -s -m 15 -o /dev/null -w '%{http_code}' -K - "$site/api/impressora/tickets" || true)
    [ "$status" = 200 ] && break
    sleep 5
done
[ "$status" = 200 ] || { echo "The website answered $status instead of 200. Nothing was changed on this notebook." >&2; exit 1; }
echo "OK"

step "Printing on this notebook"
mkdir -p "$(dirname "$settings")"
printf 'SITE_URL=%s\nIMPRESSORA_TOKEN=%s\n' "$site" "$IMPRESSORA_TOKEN" > "$settings"
sh "$bridge/install-service.sh"

printf '\nReady: %s\n' "$site"
