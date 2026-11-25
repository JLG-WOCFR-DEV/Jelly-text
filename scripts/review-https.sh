#!/bin/zsh
# Runs a command with the local certificate accepted by the recipes' Chrome, and by it alone:
#   zsh scripts/review-https.sh node scripts/run-recettes.mjs https://127.0.0.1:5274/ --set village
export JELLY_QUAL_SPKI=$(openssl x509 -in .certs/cert.pem -pubkey -noout | openssl pkey -pubin -outform DER | openssl dgst -sha256 -binary | openssl base64 -A)
[[ -n "$JELLY_QUAL_SPKI" ]] || exit 2
exec "$@"
