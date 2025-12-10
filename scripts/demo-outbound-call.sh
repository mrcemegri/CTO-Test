#!/bin/bash

# Demo script for outbound call flow
# This script demonstrates initiating an outbound call

BASE_URL="http://localhost:3000"
TARGET_NUMBER="+14155552671"  # Example number

echo "=========================================="
echo "AI Telephony Services - Outbound Call Demo"
echo "=========================================="
echo ""

echo "Step 1: Checking service health..."
HEALTH=$(curl -s -X GET "$BASE_URL/health" \
  -H "Content-Type: application/json")

echo "Health Status:"
echo "$HEALTH" | jq '.'
echo ""

echo "Step 2: Initiating outbound call to $TARGET_NUMBER..."
OUTBOUND_RESPONSE=$(curl -s -X POST "$BASE_URL/api/calls/outbound" \
  -H "Content-Type: application/json" \
  -d "{
    \"toNumber\": \"$TARGET_NUMBER\",
    \"campaignId\": \"DEMO_CAMPAIGN_001\"
  }")

echo "Outbound Call Response:"
echo "$OUTBOUND_RESPONSE" | jq '.'
echo ""

CALL_ID=$(echo "$OUTBOUND_RESPONSE" | jq -r '.data.callId')
CALL_SID=$(echo "$OUTBOUND_RESPONSE" | jq -r '.data.callSid')

if [ "$CALL_ID" != "null" ] && [ ! -z "$CALL_ID" ]; then
  echo "Call initiated successfully!"
  echo "Call ID: $CALL_ID"
  echo "Call SID: $CALL_SID"
  echo ""

  echo "Step 3: Simulating call state transitions..."
  
  # Simulate ringing
  echo "  - Call ringing..."
  curl -s -X POST "$BASE_URL/webhooks/call-status" \
    -H "Content-Type: application/x-www-form-urlencoded" \
    --data-urlencode "CallSid=$CALL_SID" \
    --data-urlencode "CallStatus=ringing" > /dev/null
  
  sleep 2
  
  # Simulate answered
  echo "  - Call answered..."
  curl -s -X POST "$BASE_URL/webhooks/call-status" \
    -H "Content-Type: application/x-www-form-urlencoded" \
    --data-urlencode "CallSid=$CALL_SID" \
    --data-urlencode "CallStatus=in-progress" > /dev/null
  
  sleep 3
  
  # Simulate completion
  echo "  - Call completed..."
  curl -s -X POST "$BASE_URL/webhooks/call-status" \
    -H "Content-Type: application/x-www-form-urlencoded" \
    --data-urlencode "CallSid=$CALL_SID" \
    --data-urlencode "CallStatus=completed" > /dev/null
  
  echo ""
  echo "Step 4: Retrieving call details..."
  curl -s -X GET "$BASE_URL/api/calls/$CALL_ID" \
    -H "Content-Type: application/json" | jq '.'
  echo ""
  
  echo "Step 5: Retrieving call analytics..."
  curl -s -X GET "$BASE_URL/api/calls/$CALL_ID/analytics" \
    -H "Content-Type: application/json" | jq '.'
  echo ""
  
  echo "Step 6: Retrieving all outbound calls..."
  curl -s -X GET "$BASE_URL/api/calls/history?direction=outbound" \
    -H "Content-Type: application/json" | jq '.'
  echo ""
else
  echo "Error: Failed to initiate outbound call"
  echo "Response: $OUTBOUND_RESPONSE"
fi

echo "=========================================="
echo "Demo completed!"
echo "=========================================="
