import { FutureOutlookService } from './future-outlook.service';

describe('FutureOutlookService (Interactive Future Outlook QA Suite TC-02 – TC-11)', () => {
  let service: FutureOutlookService;

  beforeEach(() => {
    service = new FutureOutlookService(null as any);
  });

  // =========================================================================
  // 2. Owner-Occupied Property Calculations
  // =========================================================================
  describe('Owner-Occupied Property Calculations (TC-02 – TC-04)', () => {
    const ooBaseline = {
      ooValuation: 1650000,
      ooDebt: 830000,
      ooInterestRate: 0.065,
      ooRemainingTermYears: 29,
      invValuation: 0,
      invDebt: 0,
      invPurchasePrice: 0,
      invGrossRent: 0,
      invInterestRate: 0.065,
      invIsPI: false,
      baselineNetYield: 0.035,
      adultCount: 2,
      superPropValuation: 0,
      superOtherBalance: 0,
      superPropDebt: 0,
      superPropInterestRate: 0.075,
      superPropNetCashFlow: 0,
      annualSuperContrib: 0,
    };

    it('TC-02: Home Capital Growth & Extra Repayments', () => {
      const result = service.calculateProjections(ooBaseline, {
        forecastYears: 20,
        homeGrowthRate: 0.03,
        extraMonthlyHomeLoanRepayment: 800,
        homeInterestRate: 0.065,
      });

      expect(result.heroOutputs.projectedHomeValueAtRetirement).toBe(2980084);
      expect(result.heroOutputs.ooContractualMonthlyRepayment).toBe(5305);
      expect(result.heroOutputs.ooContractualMonthlyRepayment + 800).toBe(6105);
    });

    it('TC-03: Interest Rate Reduction (Contractual Repayment Held Constant)', () => {
      const res65 = service.calculateProjections(ooBaseline, {
        forecastYears: 20,
        homeGrowthRate: 0.03,
        extraMonthlyHomeLoanRepayment: 0,
        homeInterestRate: 0.065,
      });

      const res60 = service.calculateProjections(ooBaseline, {
        forecastYears: 20,
        homeGrowthRate: 0.03,
        extraMonthlyHomeLoanRepayment: 0,
        homeInterestRate: 0.06,
      });

      // Contractual monthly repayment stays constant at $5,305/month under both rates
      expect(res65.heroOutputs.ooContractualMonthlyRepayment).toBe(5305);
      expect(res60.heroOutputs.ooContractualMonthlyRepayment).toBe(5305);

      // 6.5% baseline
      expect(res65.heroOutputs.projectedHomeDebtAtRetirement).toBe(432940);
      expect(res65.heroOutputs.ooTotalInterestPaid).toBe(876251);

      // 6.0% reduced rate
      expect(res60.heroOutputs.projectedHomeDebtAtRetirement).toBe(296128);
      expect(res60.heroOutputs.ooTotalInterestPaid).toBe(739439);

      // Net benefit
      const netBenefit =
        res65.heroOutputs.projectedHomeDebtAtRetirement -
        res60.heroOutputs.projectedHomeDebtAtRetirement;
      expect(netBenefit).toBe(136812);
    });

    it('TC-04: Downsizing Surplus & Retirement Allocation (at 6.0% rate -> loan $0, and at 6.5% rate -> loan $40,603)', () => {
      // Continuing from TC-03 at 6.0% rate + $800/mo extra repayment => loan clears to $0 before Year 20
      const result = service.calculateProjections(ooBaseline, {
        forecastYears: 20,
        homeGrowthRate: 0.03,
        extraMonthlyHomeLoanRepayment: 800,
        homeInterestRate: 0.06,
        downsizeEnabled: true,
        downsizeHomePriceToday: 800000,
      });

      expect(result.heroOutputs.projectedHomeValueAtRetirement).toBe(2980084);
      expect(result.heroOutputs.projectedHomeDebtAtRetirement).toBe(0);
      expect(result.heroOutputs.projectedDownsizerPrice).toBe(1444889);
      expect(result.heroOutputs.downsizeReleasedCapital).toBe(1535195);

      // Allocation: $600,000 to Super (2 x $300K), $935,195 to Personal Invested Capital
      expect(result.heroOutputs.downsizeToSuper).toBe(600000);
      expect(result.heroOutputs.downsizeToInvestedCapital).toBe(935195);
      expect(result.heroOutputs.superPensionIncome).toBe(30000);
      expect(Math.round(result.heroOutputs.downsizeToInvestedCapital * 0.05)).toBe(46760);

      // At 6.5% baseline rate + $800/mo extra repayment => remaining Year 20 loan $40,603 is properly deducted
      const resultAt65 = service.calculateProjections(ooBaseline, {
        forecastYears: 20,
        homeGrowthRate: 0.03,
        extraMonthlyHomeLoanRepayment: 800,
        homeInterestRate: 0.065,
        downsizeEnabled: true,
        downsizeHomePriceToday: 800000,
      });

      expect(resultAt65.heroOutputs.projectedHomeDebtAtRetirement).toBe(40603);
      expect(resultAt65.heroOutputs.downsizeReleasedCapital).toBe(1494592);
      expect(resultAt65.heroOutputs.downsizeToSuper).toBe(600000);
      expect(resultAt65.heroOutputs.downsizeToInvestedCapital).toBe(894592);
      expect(Math.round(resultAt65.heroOutputs.downsizeToInvestedCapital * 0.05)).toBe(44730);
    });
  });

  // =========================================================================
  // 3. Investment Property Calculations
  // =========================================================================
  describe('Investment Property Calculations (TC-05 – TC-06)', () => {
    const invBaseline = {
      ooValuation: 0,
      ooDebt: 0,
      ooInterestRate: 0.065,
      ooRemainingTermYears: 29,
      invValuation: 2050000,
      invPurchasePrice: 1800000,
      invDebt: 1900000,
      invGrossRent: 0,
      invInterestRate: 0.065,
      invIsPI: false, // Interest Only
      baselineNetYield: 0.035,
      adultCount: 2,
      superPropValuation: 0,
      superOtherBalance: 0,
      superPropDebt: 0,
      superPropInterestRate: 0.075,
      superPropNetCashFlow: 0,
      annualSuperContrib: 0,
    };

    it('TC-05 & TC-06: Portfolio Growth, Growing Net Yield + Extra Repayments, CGT & After-Tax Income', () => {
      const result = service.calculateProjections(invBaseline, {
        forecastYears: 20,
        propertyGrowthRate: 0.06,
        invExtraMonthlyRepayment: 800,
        netYield: 0.045, // +1.0% above 3.5% baseline
        invInterestRate: 0.065,
        cgtDiscountRate: 0.5,
        cgtTaxRate: 0.3,
        investmentReturn: 0.05,
        incomeTaxRate: 0.3,
      });

      const finalYear =
        result.yearByYearProjections[result.yearByYearProjections.length - 1];

      // TC-05: Growing Net Yield (not fixed at $1,708/mo) + $800/mo extra repayments
      expect(finalYear.investmentValuation).toBe(6574628);
      expect(result.heroOutputs.invTotalYieldCashToDebt).toBe(778395);
      expect(finalYear.investmentDebt).toBe(929605);

      // TC-06: Disposal CGT & After-Tax Retirement Income
      expect(result.heroOutputs.totalCapitalGain).toBe(4774628);
      expect(result.heroOutputs.discountedCapitalGain).toBe(2387314);
      expect(result.heroOutputs.totalCgtAtRetirement).toBe(716194);
      expect(result.heroOutputs.projectedInvestedCapital).toBe(4928829);
      expect(result.heroOutputs.projectedInvestedCapitalIncome).toBe(172509);
    });
  });

  // =========================================================================
  // 4. Superannuation Calculations
  // =========================================================================
  describe('Superannuation Calculations (TC-07 – TC-09)', () => {
    const superBaseline = {
      ooValuation: 0,
      ooDebt: 0,
      ooInterestRate: 0.065,
      ooRemainingTermYears: 29,
      invValuation: 0,
      invPurchasePrice: 0,
      invDebt: 0,
      invGrossRent: 0,
      invInterestRate: 0.065,
      invIsPI: false,
      baselineNetYield: 0.035,
      adultCount: 2,
      superPropValuation: 500000,
      superOtherBalance: 100000,
      superPropDebt: 300000,
      superPropInterestRate: 0.075,
      superPropNetCashFlow: 12000, // $1,000/month
      annualSuperContrib: 15000, // $1,250/month
    };

    it('TC-07: Super Asset Growth & Cash Flow Loan Paydown', () => {
      const result = service.calculateProjections(superBaseline, {
        forecastYears: 20,
        superReturnRate: 0.06,
        superInterestRate: 0.075,
        superExtraMonthlyContrib: 1250,
      });

      expect(result.heroOutputs.projectedSuperAssetsBeforeDebt).toBe(1924281);
      expect(result.heroOutputs.projectedSuperDebtAtRetirement).toBe(92351);
      expect(result.heroOutputs.totalSuperAtRetirement).toBe(1831930);
    });

    it('TC-08: Super Downsizer Addition & Tax-Free Retirement Income', () => {
      // Combine TC-07 super baseline with TC-04 paid-off home + $800K downsizer (2 adults -> $600K)
      const combinedBaseline = {
        ...superBaseline,
        ooValuation: 1650000,
        ooDebt: 0,
      };

      const result = service.calculateProjections(combinedBaseline, {
        forecastYears: 20,
        homeGrowthRate: 0.03,
        superReturnRate: 0.06,
        superInterestRate: 0.075,
        superExtraMonthlyContrib: 1250,
        downsizeEnabled: true,
        downsizeHomePriceToday: 800000,
        investmentReturn: 0.05,
      });

      expect(result.heroOutputs.downsizeToSuper).toBe(600000);
      expect(result.heroOutputs.totalSuperAtRetirement).toBe(2431930);
      expect(result.heroOutputs.superPensionIncome).toBe(121597);
    });

    it('TC-09: Post-Payoff Cash Flow Redirection ($2,250/mo compounding at 6%)', () => {
      // Case A: Increase horizon to 30 years with $1,000/mo net cash flow + $1,250/mo contributions ($2,250/mo total)
      const result30 = service.calculateProjections(superBaseline, {
        forecastYears: 30,
        superReturnRate: 0.06,
        superInterestRate: 0.075,
        superExtraMonthlyContrib: 1250,
      });

      const payoffYear = result30.yearByYearProjections.find((y) => y.superDebt === 0);
      expect(payoffYear).toBeDefined();
      expect(payoffYear!.year).toBe(24); // Loan clears in Month 288 (Year 24)
      expect(result30.heroOutputs.projectedSuperDebtAtRetirement).toBe(0);
      // Exact assets with $2,250/mo redirected across Years 25–30 compounding monthly at (1.06)^(1/12)
      expect(result30.heroOutputs.projectedSuperAssetsBeforeDebt).toBe(3640902);
      const pureGrowthAssets30 = Math.round(600000 * Math.pow(1.06, 30)); // $3,446,095
      expect(result30.heroOutputs.projectedSuperAssetsBeforeDebt - pureGrowthAssets30).toBe(
        194807,
      );

      // Case B: Increase monthly contributions at 20-year horizon ($2,500/mo + $1,000/mo = $3,500/mo)
      const resultHighContrib = service.calculateProjections(superBaseline, {
        forecastYears: 20,
        superReturnRate: 0.06,
        superInterestRate: 0.075,
        superExtraMonthlyContrib: 2500,
      });

      const earlyPayoffYear = resultHighContrib.yearByYearProjections.find(
        (y) => y.superDebt === 0,
      );
      expect(earlyPayoffYear).toBeDefined();
      expect(earlyPayoffYear!.year).toBe(11); // Clears in Year 11
      expect(resultHighContrib.heroOutputs.projectedSuperDebtAtRetirement).toBe(0);
      expect(resultHighContrib.heroOutputs.projectedSuperAssetsBeforeDebt).toBeGreaterThan(
        1924281,
      );
    });
  });

  // =========================================================================
  // 5. Scenarios & Dynamic Horizon / Goal Calculations (TC-10 – TC-11)
  // =========================================================================
  describe('Scenarios & Dynamic Horizon / Goal Calculations (TC-10 – TC-11)', () => {
    const fullBaseline = {
      ooValuation: 1650000,
      ooDebt: 830000,
      ooInterestRate: 0.065,
      ooRemainingTermYears: 29,
      invValuation: 2050000,
      invPurchasePrice: 1800000,
      invDebt: 1900000,
      invGrossRent: 0,
      invInterestRate: 0.065,
      invIsPI: false,
      baselineNetYield: 0.035,
      adultCount: 2,
      superPropValuation: 500000,
      superOtherBalance: 100000,
      superPropDebt: 300000,
      superPropInterestRate: 0.075,
      superPropNetCashFlow: 12000,
      annualSuperContrib: 15000,
    };

    it('TC-10: Copy Plan to What If yields $0 surplus, and Scenario B updates without mutating Scenario A', () => {
      const planLevers = {
        forecastYears: 20,
        homeGrowthRate: 0.03,
        extraMonthlyHomeLoanRepayment: 800,
        homeInterestRate: 0.065,
        propertyGrowthRate: 0.06,
        netYield: 0.045,
        invInterestRate: 0.065,
        invExtraMonthlyRepayment: 800,
        superReturnRate: 0.06,
        superInterestRate: 0.075,
        superExtraMonthlyContrib: 1250,
        targetRetirementIncomeAfterTax: 60000,
      };

      const scenarioA = service.calculateProjections(fullBaseline, planLevers);
      const copiedWhatIfLevers = { ...planLevers };
      const scenarioBCopied = service.calculateProjections(fullBaseline, copiedWhatIfLevers);

      // Surplus after Copy Plan to What If = $0
      expect(
        scenarioBCopied.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement -
          scenarioA.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement,
      ).toBe(0);

      // Modify Scenario B levers (drop rates by 0.5%, boost super contribution to $2,000/mo, add downsizer)
      const scenarioBModified = service.calculateProjections(fullBaseline, {
        ...copiedWhatIfLevers,
        homeInterestRate: 0.06,
        invInterestRate: 0.06,
        superExtraMonthlyContrib: 2000,
        downsizeEnabled: true,
        downsizeHomePriceToday: 800000,
      });

      // Re-verify Scenario A remains completely unchanged ($172,509 + $91,597 = $264,106/yr)
      const scenarioAAfter = service.calculateProjections(fullBaseline, planLevers);
      expect(scenarioAAfter.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement).toBe(
        264106,
      );
      expect(scenarioAAfter.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement).toBe(
        scenarioA.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement,
      );

      // What If surplus updates dynamically (> $0)
      const updatedSurplus =
        scenarioBModified.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement -
        scenarioAAfter.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement;
      expect(updatedSurplus).toBeGreaterThan(0);
    });

    it('TC-11: Dynamic Years Until Retirement and Income Goal (p.a.) updates', () => {
      const baseLevers = {
        forecastYears: 20,
        homeGrowthRate: 0.03,
        propertyGrowthRate: 0.06,
        netYield: 0.045,
        invExtraMonthlyRepayment: 800,
        superReturnRate: 0.06,
        superInterestRate: 0.075,
        superExtraMonthlyContrib: 1250,
        targetRetirementIncomeAfterTax: 60000,
      };

      const yr15 = service.calculateProjections(fullBaseline, {
        ...baseLevers,
        forecastYears: 15,
      });
      const yr25 = service.calculateProjections(fullBaseline, {
        ...baseLevers,
        forecastYears: 25,
      });

      expect(yr15.yearByYearProjections).toHaveLength(16); // Year 0..15
      expect(yr25.yearByYearProjections).toHaveLength(26); // Year 0..25
      expect(yr25.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement).toBeGreaterThan(
        yr15.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement,
      );

      // Income Goal change from $60,000 to $120,000 halves goal achievement % and updates target surplus
      const goal60 = service.calculateProjections(fullBaseline, {
        ...baseLevers,
        targetRetirementIncomeAfterTax: 60000,
      });
      const goal120 = service.calculateProjections(fullBaseline, {
        ...baseLevers,
        targetRetirementIncomeAfterTax: 120000,
      });

      const pctAt60 = Math.round(
        (goal60.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement / 60000) * 100,
      );
      const pctAt120 = Math.round(
        (goal120.heroOutputs.totalProjectedAfterTaxIncomeAtRetirement / 120000) * 100,
      );

      expect(pctAt60).toBe(440); // $264,106 / $60,000 = 440%
      expect(pctAt120).toBe(220); // $264,106 / $120,000 = 220%
      expect(
        goal60.heroOutputs.incomeSurplusOrShortfall -
          goal120.heroOutputs.incomeSurplusOrShortfall,
      ).toBe(60000);
    });
  });
});
