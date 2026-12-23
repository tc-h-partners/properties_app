# Interactive Future Outlook: Calculation Reference & Technical Specification

> **Module Overview**: The **Interactive Future Outlook** module projects client wealth accumulation, monthly mortgage amortization (with fixed contractual repayments under interest-rate changes), growing net-yield debt reduction, SMSF/Superannuation loan payoff & contribution redirection, downsizing liquidity events, flat-discount Capital Gains Tax (CGT), and post-retirement after-tax income across a 5-to-35-year horizon.

This document specifies all variables, baselines, interactive levers, global settings, and mathematical formulas used consistently across both the **Frontend Real-Time Interactive Engine** ([`ReviewWorkspaceReport.tsx`](file:///Users/ritika/Desktop/Work/Binny/properties_app/Frontend/src/components/household/ReviewWorkspaceReport.tsx)) and the **Backend Discrete Simulation Engine** ([`future-outlook.service.ts`](file:///Users/ritika/Desktop/Work/Binny/properties_app/Backend/src/modules/future-outlook/future-outlook.service.ts)).

---

## 1. Interactive Levers & UI Controls

### A. Home (Owner Occupied)
Header displays **Current Value** and **Loan Balance**, with badge **Projected Value – FY{targetYear}**.

| Lever | Identifier | Range | Step | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Home growth p.a.** | `homeGrowthRate` | `0% – 10%` | `0.1%` | Annual capital growth rate compounded over projection period |
| **Extra repayments** | `homeExtraRepayment` | `\$0 – \$5,000` | `\$50` | Additional monthly principal repayment on top of contractual P&I |
| **Interest Rate** | `homeInterestRate` | `1% – 12%` | `0.01%` | Assumed future home loan interest rate (displays `Current: x%`) |
| **Downsize price (today)** | `homeDownsizerPrice` | `\$0 – \$1,500,000` | `\$25,000` | Current market price of replacement property to downsize into |

### B. Investment Properties
Header displays **Total: X properties** inline with the title, plus **Current Value** and **Loan Balance**, with badge **Projected Net Equity – FY{targetYear}**.

| Lever | Identifier | Range | Step | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Property growth (CAGR)** | `invGrowthRate` | `0% – 12%` | `0.1%` | Annual capital growth rate (displays `Your Portfolio: x%`) |
| **Net Yield** | `invNetYield` | `0% – 10%` | `0.1%` | Assumed net rental yield (displays `Your Portfolio: x%`) |
| **Interest Rate** | `invInterestRate` | `1% – 12%` | `0.01%` | Assumed future investment loan rate (displays `Current: x%`) |
| **Extra repayments** | `invExtraRepayment` | `\$0 – \$5,000` | `\$50` | Additional monthly principal repayment directed to investment debt |
| **Additional investment** | `invAddlInvestment` | `None / +\$250k / +\$500k / +\$1.0M` | Dropdown | Additional investment property acquisition at Year 5 |

### C. Superannuation
Header displays **Current Prop Value**, **Loan Balance**, and **Other Invest Bal** separately, with badge **Projected Balance – FY{targetYear}**.

| Lever | Identifier | Range | Step | Description |
| :--- | :--- | :--- | :--- | :--- |
| **Return p.a.** | `superReturnRate` | `0% – 12%` | `0.1%` | Annual growth rate applied to both super property & other super investments |
| **Interest Rate** | `superInterestRate` | `1% – 12%` | `0.01%` | Assumed future interest rate for SMSF property loan (displays `Current: x%`) |
| **Extra contribution** | `superExtraContrib` | `\$0 – \$5,000` | `\$50` | Monthly super contribution directed to loan payoff then investments |

---

## 2. Mathematical Models & Calculation Instructions

### 1. Owner-Occupied Property

1. **Home Growth**:
   $$\text{ProjectedHomeValue}(T) = \text{baseHomeVal} \times (1 + g_H)^T$$

2. **Contractual P&I Repayment (Fixed)**:
   Calculated once from the starting loan balance $L_0$, current interest rate $r_0$, and remaining loan term $N_{\text{rem}}$ (in years, derived from loan maturity date, default 29 years):
   $$i_0 = \frac{r_0}{12}, \quad n_0 = N_{\text{rem}} \times 12, \quad M_{\text{contract}} = L_0 \times \frac{i_0 (1 + i_0)^{n_0}}{(1 + i_0)^{n_0} - 1}$$

3. **Monthly Loan Amortization (Extra Repayments + Assumed Interest Rate)**:
   - Keep $M_{\text{contract}}$ **unchanged** when the user nominates an assumed future interest rate $r_{\text{assumed}}$.
   - Total monthly payment: $M_{\text{total}} = M_{\text{contract}} + E_H$.
   - For each month $m = 1 \dots 12T$:
     $$\text{interest}_m = \text{bal}_{m-1} \times \frac{r_{\text{assumed}}}{12}$$
     $$\text{principal}_m = \min\big(\text{bal}_{m-1}, \; \max(0, M_{\text{total}} - \text{interest}_m)\big)$$
     $$\text{bal}_m = \text{bal}_{m-1} - \text{principal}_m$$
   - Any interest rate reduction is retained through faster principal reduction rather than treated as a separate cash benefit.

4. **Downsizer Price & Surplus Allocation (at Year $T$)**:
   - Projected replacement home purchase price (grown at $g_H$):
     $$\text{ProjectedDownsizerPrice} = D_P \times (1 + g_H)^T$$
   - Downsizing surplus (ignoring selling costs):
     $$\text{DownsizingSurplus} = \max\Big(0, \; \text{ProjectedHomeValue}(T) - \text{bal}_{12T} - \text{ProjectedDownsizerPrice}\Big)$$
   - Allocation (eligible contributors = `adultCount` from household data, limit \$300,000/adult):
     $$\text{DownsizeToSuper} = \min\big(\text{DownsizingSurplus}, \; \$300,000 \times \text{adultCount}\big)$$
     $$\text{DownsizeToPersonalInvestedCapital} = \max\big(0, \; \text{DownsizingSurplus} - \text{DownsizeToSuper}\big)$$

---

### 2. Investment Properties

1. **Projected Property Value**:
   $$\text{InvValue}(t) = \text{baseInvVal} \times (1 + g_I)^t + \mathbf{1}_{t \ge 5} \cdot A_I \times (1 + g_I)^{t - 5}$$

2. **Monthly Loan Balance (Extra Repayments + Growing Net Yield Cash Flow + Interest Rate)**:
   - Net yield improvement above client baseline: $\Delta y = \max(0, y_{\text{assumed}} - y_{\text{baseline}})$.
   - For each month $m = 1 \dots 12T$, additional net yield cash grows as the portfolio grows:
     $$\text{monthlyYieldCash}_m = \frac{\text{InvValue}(m / 12) \times \Delta y}{12}$$
   - For **Interest Only (IO)** loans:
     $$\text{rateSavings}_m = \max\left(0, \; \frac{r_{\text{inv,current}} - r_{\text{inv,assumed}}}{12} \times \text{invDebt}_{m-1}\right)$$
     $$\text{invDebt}_m = \max\big(0, \; \text{invDebt}_{m-1} - (E_I + \text{monthlyYieldCash}_m + \text{rateSavings}_m)\big)$$
   - For **P&I** loans: contractual P&I payment (fixed at baseline rate) plus $E_I + \text{monthlyYieldCash}_m$, amortized monthly at $r_{\text{inv,assumed}} / 12$.

3. **Revised Capital Gains Tax (CGT) at Retirement ($T$)**:
   Both the CGT discount (`cgtDiscountRate`, default `50%`) and flat tax rate (`cgtTaxRate`, default `30%`) are formula-driven:
   $$\text{TotalCapitalGain} = \max\big(0, \; \text{InvValue}(T) - (\text{baseInvPurchasePrice} + A_I)\big)$$
   $$\text{DiscountedGain} = \text{TotalCapitalGain} \times (1 - \text{cgtDiscountRate})$$
   $$\text{EstimatedCGT} = \text{round}\big(\text{DiscountedGain} \times \text{cgtTaxRate}\big)$$

4. **Personal Invested Capital & After-Tax Retirement Income**:
   $$\text{PersonalInvestedCapital} = \max\Big(0, \; \text{InvValue}(T) - \text{invDebt}_{12T} - \text{EstimatedCGT} + \text{DownsizeToPersonalInvestedCapital}\Big)$$
   $$\text{NetReturnRate} = \text{investmentReturn} \times (1 - \text{incomeTaxRate}) = 5\% \times 70\% = 3.5\% \text{ p.a.}$$
   $$\text{PersonalInvestedCapitalIncome} = \text{round}\big(\text{PersonalInvestedCapital} \times \text{NetReturnRate}\big)$$

---

### 3. Superannuation

1. **Asset Growth**:
   Both Super Investment Property (`baseSuperPropVal`) and Other Super Investments (`baseSuperOtherVal`) grow monthly at $(1 + r_S)^{1/12}$.

2. **Loan Payoff Priority & Cash Flow Redirection**:
   - Monthly available cash flow: $C_{\text{avail}} = \frac{\text{superPropNetCashFlow}}{12} + C_S$.
   - For each month $m = 1 \dots 12T$:
     - While $\text{superDebt} > 0$: accrue interest $\text{superDebt} \times \frac{r_{\text{super}}}{12}$ and apply $C_{\text{avail}}$ to pay down the loan as quickly as possible. If $C_{\text{avail}} \ge \text{superDebt} + \text{interest}$, clear the loan to `\$0` and redirect the remaining surplus into `superOtherVal`.
     - Once $\text{superDebt} = 0$: redirect 100% of $C_{\text{avail}}$ into `superOtherVal` to compound at $r_S$ until retirement.

3. **Retirement Position & Tax-Free Income**:
   $$\text{NetSuperAssets} = \max\big(0, \; \text{superPropVal}_{12T} + \text{superOtherVal}_{12T} - \text{superDebt}_{12T}\big)$$
   $$\text{TotalNetSuperAtRetirement} = \text{NetSuperAssets} + \text{DownsizeToSuper}$$
   $$\text{SuperRetirementIncome} = \text{round}\big(\text{TotalNetSuperAtRetirement} \times \text{investmentReturn}\big)$$
   *(Default `5%` p.a., `0%` retirement-phase earnings tax.)*

---

### 4. Total Projected After-Tax Retirement Income

$$\text{TotalProjectedAfterTaxIncome} = \text{PersonalInvestedCapitalIncome} + \text{SuperRetirementIncome}$$
