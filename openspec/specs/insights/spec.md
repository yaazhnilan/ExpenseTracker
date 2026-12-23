# insights Specification

## Purpose
Showing where the money went in a month or a year, with as few cards as possible.

## Requirements

### Requirement: Insights shows only the main cards
For a month, Insights SHALL show spent, income, saved and average per day, then spending pace, where it went, the last 6 months, category limits if any are set, savings if there are any, and the PDF report. For a year it SHALL show month by month instead of pace and the last 6 months, and no category limits. It MUST NOT show spending by needs and wants, by day of the week, by place or by payment method, or a list of remarks.

#### Scenario: A month with spending
- **WHEN** December 2026 has a ₹60,000 salary, a ₹8,000 SIP, a ₹2,000 limit on Food and UPI expenses at two shops
- **THEN** Insights shows Spending pace, Where it went, Last 6 months, Category limits and Savings, and no other cards

#### Scenario: A year with spending
- **WHEN** the person switches the same data to the year 2026
- **THEN** Insights shows Month by month, Where it went and Savings, and no other cards

### Requirement: The Savings card is only in Insights
The Savings card SHALL be shown in Insights and MUST NOT be shown on Home.

#### Scenario: A month with a saving
- **WHEN** December 2026 has a ₹60,000 salary and an ₹8,000 SIP
- **THEN** Insights shows ₹8,000 saved this month, and Home has no Savings card
