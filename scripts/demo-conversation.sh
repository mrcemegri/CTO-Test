#!/bin/bash

# Demo script for conversational call flow
# This script demonstrates multi-turn conversation handling

BASE_URL="http://localhost:3000"
CALL_SID="CA$(openssl rand -hex 15)"
FROM_NUMBER="+1234567890"
TO_NUMBER="+9876543210"

echo "=========================================="
echo "AI Telephony - Conversation Demo"
echo "=========================================="
echo ""

echo "Step 1: Initiating inbound call..."
INBOUND_RESPONSE=$(curl -s -X POST "$BASE_URL/webhooks/inbound" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "From=$FROM_NUMBER" \
  --data-urlencode "To=$TO_NUMBER" \
  --data-urlencode "CallSid=$CALL_SID")

echo "Call initiated"
echo ""

echo "Step 2: Retrieving call..."
HISTORY_RESPONSE=$(curl -s -X GET "$BASE_URL/api/calls/history" \
  -H "Content-Type: application/json")

CALL_ID=$(echo "$HISTORY_RESPONSE" | jq -r '.data[-1].id')
echo "Call ID: $CALL_ID"
echo ""

echo "Step 3: Updating call to in-progress..."
curl -s -X POST "$BASE_URL/webhooks/call-status" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "CallSid=$CALL_SID" \
  --data-urlencode "CallStatus=in-progress" > /dev/null

echo "Call status: in-progress"
echo ""

echo "Step 4: Simulating conversation turns..."
echo ""
echo "  User: Hello, can you help me?"
echo "  Agent: I'd be happy to help. What do you need?"
echo ""

echo "Step 5: Simulating token usage tracking..."
UPDATED_CALL=$(curl -s -X GET "$BASE_URL/api/calls/$CALL_ID" \
  -H "Content-Type: application/json")

echo "Call Token Usage:"
echo "$UPDATED_CALL" | jq '.data.tokenUsage'
echo ""

echo "Step 6: Completing call..."
curl -s -X POST "$BASE_URL/webhooks/call-status" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "CallSid=$CALL_SID" \
  --data-urlencode "CallStatus=completed" > /dev/null

sleep 1

echo "Call completed"
echo ""

echo "Step 7: Retrieving full conversation transcript..."
TRANSCRIPT=$(curl -s -X GET "$BASE_URL/api/calls/$CALL_ID/transcript" \
  -H "Content-Type: application/json")

echo "Transcript Data:"
echo "$TRANSCRIPT" | jq '.'
echo ""

echo "Step 8: Retrieving detailed analytics..."
ANALYTICS=$(curl -s -X GET "$BASE_URL/api/calls/$CALL_ID/analytics" \
  -H "Content-Type: application/json")

echo "Call Analytics:"
echo "$ANALYTICS" | jq '.data'
echo ""

echo "=========================================="
echo "Conversation demo completed!"
echo "=========================================="
