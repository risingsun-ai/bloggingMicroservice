#!/bin/bash
set -e

echo "══════════════════════════════════════════════"
echo "🚀 Event-Driven Blogging System E2E Test"
echo "══════════════════════════════════════════════"

# Helper for curl
api_request() {
  local method=$1
  local url=$2
  local body=$3
  local token=$4

  if [ -n "$token" ]; then
    if [ -n "$body" ]; then
      curl -s -X $method "$url" -H "Content-Type: application/json" -H "Authorization: Bearer $token" -d "$body"
    else
      curl -s -X $method "$url" -H "Authorization: Bearer $token"
    fi
  else
    if [ -n "$body" ]; then
      curl -s -X $method "$url" -H "Content-Type: application/json" -d "$body"
    else
      curl -s -X $method "$url"
    fi
  fi
}

echo "► 1. Registering new user (Author role)..."
REG_EMAIL="test$(date +%s)@example.com"
REG_RES=$(api_request POST "http://localhost:3001/api/auth/register" "{\"email\":\"$REG_EMAIL\", \"password\":\"secret\", \"firstName\":\"Tester\", \"role\":\"Author\"}")
USER_ID=$(echo $REG_RES | jq -r '.user.id')

if [ "$USER_ID" == "null" ] || [ -z "$USER_ID" ]; then
  echo "❌ Registration failed: $REG_RES"
  exit 1
fi
echo "✅ User registered with ID: $USER_ID"

echo "► 2. Logging in..."
LOGIN_RES=$(api_request POST "http://localhost:3001/api/auth/login" "{\"email\":\"$REG_EMAIL\", \"password\":\"secret\"}")
TOKEN=$(echo $LOGIN_RES | jq -r '.token')

if [ "$TOKEN" == "null" ] || [ -z "$TOKEN" ]; then
  echo "❌ Login failed"
  exit 1
fi
echo "✅ Logged in, JWT acquired."

echo "► 3. Creating a new Article (Draft)..."
ART_RES=$(api_request POST "http://localhost:3002/api/articles" "{\"title\":\"End to End Test\", \"content\":\"This is an E2E test.\"}" "$TOKEN")
ART_ID=$(echo $ART_RES | jq -r '.id')
ART_STATUS=$(echo $ART_RES | jq -r '.status')

if [ "$ART_ID" == "null" ] || [ -z "$ART_ID" ]; then
  echo "❌ Article creation failed: $ART_RES"
  exit 1
fi
echo "✅ Article created ($ART_STATUS), ID: $ART_ID"

echo "► 4. Publishing the Article (Triggers event)..."
PUB_RES=$(api_request PATCH "http://localhost:3002/api/articles/$ART_ID/publish" "" "$TOKEN")
NEW_STATUS=$(echo $PUB_RES | jq -r '.article.status')

if [ "$NEW_STATUS" != "Published" ]; then
  echo "❌ Article publish failed: $PUB_RES"
  exit 1
fi
echo "✅ Article published ($NEW_STATUS)."

echo "► 5. Waiting 2 seconds for RabbitMQ events to settle..."
sleep 2

echo "► 6. Verifying events in Analytics Service..."
ANALYTICS_RES=$(api_request GET "http://localhost:3004/api/events/summary")
USER_CREATED=$(echo $ANALYTICS_RES | jq '.[] | select(.routingKey=="user.created") | .count')
ARTICLE_PUB=$(echo $ANALYTICS_RES | jq '.[] | select(.routingKey=="article.published") | .count')

if [ -n "$USER_CREATED" ] && [ "$USER_CREATED" -gt 0 ]; then
  echo "✅ user.created event confirmed in Analytics."
else
  echo "❌ user.created event NOT found."
  exit 1
fi

if [ -n "$ARTICLE_PUB" ] && [ "$ARTICLE_PUB" -gt 0 ]; then
  echo "✅ article.published event confirmed in Analytics."
else
  echo "❌ article.published event NOT found."
  exit 1
fi

echo "══════════════════════════════════════════════"
echo "🎉 ALL E2E TESTS PASSED SMOOTHLY!"
echo "══════════════════════════════════════════════"
