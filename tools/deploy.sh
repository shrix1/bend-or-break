#!/bin/bash
# Puts the game online at https://bend.shrix1.com, on the Cloudflare account shrix1 and nowhere else.
# With the password in BOB_PASSWORD it also looks behind the door afterwards; how to hand it over safely: README.md.
# The password itself is set separately and stays set: npx wrangler secret put PASSWORD -c server/wrangler.jsonc
set -euo pipefail
cd "$(dirname "$0")/.."
ACCOUNT=741e0b7d58326eebd8f219993f452499 # shrix1, the same as in server/wrangler.jsonc
HOST=bend.shrix1.com
export CLOUDFLARE_ACCOUNT_ID=$ACCOUNT WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true
# a token or another profile in the environment would silently win over the login of this Mac
unset CLOUDFLARE_API_TOKEN CF_API_TOKEN CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL CLOUDFLARE_AUTH_PROFILE
W=node_modules/.bin/wrangler
# from here on only this script knows it, not every program it starts
PASS=${BOB_PASSWORD:-}; unset BOB_PASSWORD
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT

# Without a terminal Wrangler takes an address away from whatever uses it and says nothing; with a terminal it asks first.
# So it always gets one here, and nobody but this script answers: every question gets a no.
careful() {
  env -u CI expect -f - "$@" <<'EXPECT'
set timeout -1
set stty_init "columns 160 rows 50"
spawn -noecho {*}$argv
expect {
  -re {\((Y/n|y/N)\)} { send "n"; exp_continue }
  eof
}
exit [lindex [wait] 3]
EXPECT
}
# status and page of an address: "000" if nobody answers
ask() { curl -sS --max-time 10 -D "$T/head" -o "$T/body" -w '%{http_code}' "$@" 2>/dev/null || true; }

# first all of it, then look: a pipe that closes early would count as a failure
WHO=$($W whoami 2>/dev/null || true)
if [[ "$WHO" != *"$ACCOUNT"* ]]; then
  echo "The Cloudflare login of this Mac does not reach the account that owns shrix1.com. Nothing was changed."
  echo "Sign in with: npx wrangler login"
  exit 1
fi

# Who lives at the address now? Free is: nobody, this game, or the wildcard of shrix1.com, which sends every unused name to Vercel.
: >"$T/head"; : >"$T/body"; CODE=$(ask "https://$HOST/")
if [ "$CODE" != 000 ] && ! grep -q '<title>Bend or Break</title>' "$T/body" && ! grep -qi '^x-vercel-error: DEPLOYMENT_NOT_FOUND' "$T/head"; then
  echo "https://$HOST is already used by something else (it answers $CODE). Nothing was changed."
  exit 1
fi

node_modules/.bin/tsc --noEmit
node_modules/.bin/tsc --noEmit -p server
node --test tests/*.test.ts
node tools/build.mjs
# every build carries its own mark, so that the check below cannot mistake the old version for the new one
MARK=$(date -u +%Y%m%d%H%M%S)
if ! careful $W deploy -c server/wrangler.jsonc --var "BUILD:$MARK" --message "build $MARK"; then
  echo "Cloudflare did not take it, or $HOST already belongs to something else. Whatever was on that address is untouched."
  exit 1
fi

# the password goes to curl through a pipe: in the command line every program on this Mac could read it
login() { local p=${PASS//\\/\\\\}; p=${p//\"/\\\"}; printf 'user = "play:%s"\n' "$p"; }
echo "Checking the door ..."
for _ in $(seq 1 60); do
  CODE=$(ask "https://$HOST/")
  if [ "$CODE" = 200 ]; then echo "DANGER: https://$HOST opens WITHOUT a password. Take it offline now: npx wrangler delete -c server/wrangler.jsonc"; exit 3; fi
  if [ "$CODE" = 503 ] && grep -q '<title>Bend or Break</title>' "$T/body"; then
    echo "Deployed ($MARK), but closed for everybody: no password is set yet. Set it, it works at once:"
    echo "  npx wrangler secret put PASSWORD -c server/wrangler.jsonc"
    exit 2
  fi
  if [ "$CODE" = 401 ] && grep -qi '^www-authenticate: basic realm="Bend or Break"' "$T/head"; then
    if [ -z "$PASS" ]; then
      echo "Online: https://$HOST asks for the password ($MARK)."
      echo "Whether it is already the new version could not be checked: that needs BOB_PASSWORD."
      exit 0
    fi
    CODE=$(login | ask -K - "https://$HOST/api/health")
    if [ "$CODE" = 200 ] && grep -q "\"build\":\"$MARK\"" "$T/body"; then echo "Live: https://$HOST ($MARK)"; exit 0; fi
    # every wrong try counts against this address: do not repeat it
    if [ "$CODE" = 401 ] || [ "$CODE" = 429 ]; then echo "Deployed ($MARK) and the door is closed, but BOB_PASSWORD is not the password (answer $CODE)."; exit 2; fi
  fi
  sleep 3
done
echo "Deployed ($MARK), but https://$HOST does not show the new version yet (last answer: $CODE)."
echo "A new address can take a few minutes; try it in the browser."
exit 2
