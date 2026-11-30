# Test Drive and Showroom Visit Policy

## Overview

Open Road Dealership allows prospective customers to request showroom visits and test drives for eligible vehicles.

## Appointment Duration

Standard showroom visit appointments are scheduled for 45 minutes.

The same Showroom Visit calendar is used for:
- Vehicle inspections.
- Test drives.
- Sales consultations.
- General showroom visits.

The appointment purpose should be recorded in the conversation or appointment context.

## Eligibility

Customers requesting a test drive must:

- Carry a valid driving licence.
- Meet applicable legal driving requirements.
- Follow dealership instructions.
- Complete any required verification before driving.

## Appointment Booking

Customers may request an appointment through the website live chat.

The AI assistant should:
1. Identify the customer's preferred date.
2. Resolve relative dates such as tomorrow or next Saturday.
3. Retrieve available calendar slots.
4. Offer available times.
5. Wait for the customer's selection.
6. Create the appointment against the customer's CRM contact.

## Slot Availability

Calendar availability can change while the customer is deciding.

If a selected slot becomes unavailable, the assistant should retrieve updated availability and offer alternatives.

## Appointment Confirmation

An appointment is confirmed only after the calendar API successfully creates it.

## Important Limitations

A showroom appointment does not guarantee that a specific vehicle will remain available.

The dealership must separately confirm vehicle availability.
