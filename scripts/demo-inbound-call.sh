#!/bin/bash

# Demo script for inbound call flow
# This script simulates an inbound call and demonstrates the complete flow

BASE_URL="http://localhost:3000"
CALL_SID="CA$(openssl rand -hex 15)"
FROM_NUMBER="+1234567890"
TO_NUMBER="+9876543210"

echo "=========================================="
echo "AI Telephony Services - Inbound Call Demo"
echo "=========================================="
echo ""

echo "Step 1: Simulating inbound call..."
INBOUND_RESPONSE=$(curl -s -X POST "$BASE_URL/webhooks/inbound" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "From=$FROM_NUMBER" \
  --data-urlencode "To=$TO_NUMBER" \
  --data-urlencode "CallSid=$CALL_SID")

echo "Inbound Response:"
echo "$INBOUND_RESPONSE" | head -5
echo ""

echo "Step 2: Waiting for call to be established..."
sleep 2

echo "Step 3: Updating call status to in-progress..."
curl -s -X POST "$BASE_URL/webhooks/call-status" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "CallSid=$CALL_SID" \
  --data-urlencode "CallStatus=in-progress" > /dev/null

echo "Call status updated"
echo ""

echo "Step 4: Retrieving call history..."
HISTORY_RESPONSE=$(curl -s -X GET "$BASE_URL/api/calls/history" \
  -H "Content-Type: application/json")

CALL_ID=$(echo "$HISTORY_RESPONSE" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)

echo "Call History:"
echo "$HISTORY_RESPONSE" | jq '.data | length'
echo "Total calls: $(echo "$HISTORY_RESPONSE" | jq '.count')"
echo ""

echo "Step 5: Getting call details..."
curl -s -X GET "$BASE_URL/api/calls/$CALL_ID" \
  -H "Content-Type: application/json" | jq '.'
echo ""

echo "Step 6: Simulating call completion..."
curl -s -X POST "$BASE_URL/webhooks/call-status" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "CallSid=$CALL_SID" \
  --data-urlencode "CallStatus=completed" > /dev/null

echo "Call completed"
echo ""

echo "Step 7: Getting call analytics..."
curl -s -X GET "$BASE_URL/api/calls/$CALL_ID/analytics" \
  -H "Content-Type: application/json" | jq '.'
echo ""

echo "Step 8: Getting call transcript..."
curl -s -X GET "$BASE_URL/api/calls/$CALL_ID/transcript" \
  -H "Content-Type: application/json" | jq '.'
echo ""

echo "=========================================="
echo "Demo completed successfully!"
echo "=========================================="
