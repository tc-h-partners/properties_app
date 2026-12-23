import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FutureOutlookLeversDto } from './dto/future-outlook.dto';

@Injectable()
export class FutureOutlookService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeRate(val: number | undefined, fallback: number): number {
    if (val === undefined || val === null || Number.isNaN(val)) return fallback;
    return val > 1 ? val / 100 : val;
  }

  private parseRemainingTermYears(maturityDate?: string | null, fallback = 29): number {
    if (!maturityDate || maturityDate === '----') return fallback;
    let parsed: Date | null = null;
    const dmy = maturityDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) {
      parsed = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    } else {
      const d = new Date(maturityDate);
      if (!Number.isNaN(d.getTime())) parsed = d;
    }
    if (!parsed) return fallback;
    const diffYears = (parsed.getTime() - Date.now()) / (365.25 * 24 * 3600 * 1000);
    if (diffYears >= 1 && diffYears <= 40) return Math.round(diffYears);
    return fallback;
  }

  private calcMonthlyPI(principal: number, annualRate: number, termYears: number): number {
    if (principal <= 0) return 0;
    const n = Math.max(1, Math.round(termYears * 12));
    const i = annualRate / 12;
    if (i <= 0) return principal / n;
    const factor = Math.pow(1 + i, n);
    return (principal * i * factor) / (factor - 1);
  }

  private async getReviewWithHousehold(adviserId: string, reviewId: string) {
    const review = await this.prisma.annualReview.findUnique({
      where: { id: reviewId },
      include: {
        household: {
          include: {
            members: true,
            entities: true,
            properties: {
              where: { isActive: true },
              include: {
                entity: true,
                loans: { where: { isActive: true } },
              },
            },
          },
        },
        propertySnapshots: true,
        loanSnapshots: true,
        futureOutlook: true,
      },
    });

    if (!review) throw new NotFoundException('Review not found');
    if (review.household.adviserId !== adviserId) {
      throw new ForbiddenException('Access denied: You do not manage this client household');
    }

    return review;
  }

  calculateProjections(baselineData: any, levers: FutureOutlookLeversDto) {
    const forecastYears = levers.forecastYears || 20;
    const invGrowth = this.normalizeRate(levers.propertyGrowthRate, 0.06);
    const homeGrowth = this.normalizeRate(levers.homeGrowthRate, invGrowth);
    const rentGrowth = this.normalizeRate(levers.rentalGrowthRate, 0.035);
    const superReturn = this.normalizeRate(levers.superReturnRate, 0.06);

    const extraMonthlyHomeLoan = levers.extraMonthlyHomeLoanRepayment || 0;
    const invExtraMonthly = levers.invExtraMonthlyRepayment || 0;
    const invAddlInvestment = levers.invAddlInvestment || 0;
    const targetIncome = levers.targetRetirementIncomeAfterTax || 60000;

    // Interest rates (current baseline vs assumed future)
    const currentHomeRate = this.normalizeRate(baselineData.ooInterestRate, 0.065);
    const assumedHomeRate = this.normalizeRate(levers.homeInterestRate, currentHomeRate);
    const homeRemainingTerm = baselineData.ooRemainingTermYears || 29;

    const currentInvRate = this.normalizeRate(baselineData.invInterestRate, 0.065);
    const assumedInvRate = this.normalizeRate(levers.invInterestRate, currentInvRate);
    const invRemainingTerm = baselineData.invRemainingTermYears || 29;
    const invIsPI = Boolean(baselineData.invIsPI);

    const currentSuperRate = this.normalizeRate(baselineData.superPropInterestRate, 0.075);
    const assumedSuperRate = this.normalizeRate(levers.superInterestRate, currentSuperRate);

    // Global Assumptions & Enhanced Levers
    const baselineNetYield = this.normalizeRate(baselineData.baselineNetYield, 0.035);
    const netYield = this.normalizeRate(levers.netYield, baselineNetYield);
    const forecastCpi = this.normalizeRate(levers.forecastCpi, 0.030);
    const cgtDiscountRate = this.normalizeRate(levers.cgtDiscountRate, 0.50);
    const cgtTaxRate = this.normalizeRate(levers.cgtTaxRate, 0.30);
    const investmentReturn = this.normalizeRate(levers.investmentReturn, 0.05);
    const incomeTaxRate = this.normalizeRate(levers.incomeTaxRate, 0.30);

    const downsizeHomePriceToday = levers.downsizeHomePriceToday || 0;
    const downsizeEnabled =
      levers.downsizeEnabled !== undefined
        ? levers.downsizeEnabled
        : downsizeHomePriceToday > 0;
    const downsizeYear = forecastYears;
    const adultCount = Math.max(1, baselineData.adultCount || 2);

    // Baselines at Year 0
    const baseOoVal = Number(baselineData.ooValuation || 0);
    const baseOoDebt = Number(baselineData.ooDebt || 0);
    const baseInvVal = Number(baselineData.invValuation || 0);
    const baseInvDebt = Number(baselineData.invDebt || 0);
    const baseInvPurchasePrice =
      Number(baselineData.invPurchasePrice || 0) > 0
        ? Number(baselineData.invPurchasePrice)
        : baseInvVal;
    const baseInvGrossRent = Number(baselineData.invGrossRent || 0);

    // Superannuation baselines (SMSF Property + Other Super Investments)
    const baseSuperPropVal = Number(baselineData.superPropValuation || 0);
    const baseSuperOtherVal = Number(
      baselineData.superOtherBalance !== undefined
        ? baselineData.superOtherBalance
        : baselineData.superBalance || 0,
    );
    const baseSuperDebt = Number(baselineData.superPropDebt || 0);
    const superPropMonthlyCashFlow = Number(baselineData.superPropNetCashFlow || 0) / 12;
    const superMonthlyContrib =
      levers.superExtraMonthlyContrib !== undefined
        ? levers.superExtraMonthlyContrib
        : Number(baselineData.annualSuperContrib || 0) / 12;

    // 1. Owner-Occupied Contractual Monthly P&I Repayment (unchanged when rate changes)
    const ooContractualMonthly = this.calcMonthlyPI(baseOoDebt, currentHomeRate, homeRemainingTerm);
    const ooMonthlyRate = assumedHomeRate / 12;

    // 2. Investment Loan setup (IO or P&I)
    const invContractualPI = invIsPI
      ? this.calcMonthlyPI(baseInvDebt, currentInvRate, invRemainingTerm)
      : 0;
    const invYieldImprovement = Math.max(
      0,
      Math.round((netYield - baselineNetYield) * 1000000) / 1000000,
    );
    const invMonthlyRate = assumedInvRate / 12;

    // 3. Superannuation Loan & Asset growth setup
    const superMonthlyRate = assumedSuperRate / 12;
    const superMonthlyGrowthFactor = Math.pow(1 + superReturn, 1 / 12);
    const superAvailableMonthlyCash = Math.max(0, superPropMonthlyCashFlow + superMonthlyContrib);

    // Running simulation state
    let ooDebt = baseOoDebt;
    let ooTotalInterestPaid = 0;
    let invDebt = baseInvDebt;
    let invTotalYieldCashToDebt = 0;
    let invTotalInterestPaid = 0;
    let superPropVal = baseSuperPropVal;
    let superOtherVal = baseSuperOtherVal;
    let superDebt = baseSuperDebt;

    const yearByYear = [];

    const startSuperNet = Math.max(0, baseSuperPropVal + baseSuperOtherVal - baseSuperDebt);
    const startTotalPropVal = baseOoVal + baseInvVal;
    const startTotalDebt = baseOoDebt + baseInvDebt;
    const startNetEquity = startTotalPropVal - startTotalDebt;

    // Year 0
    yearByYear.push({
      year: 0,
      calendarYear: new Date().getFullYear(),
      ownerOccupiedValuation: Math.round(baseOoVal),
      ownerOccupiedDebt: Math.round(baseOoDebt),
      ownerOccupiedEquity: Math.round(Math.max(0, baseOoVal - baseOoDebt)),
      investmentValuation: Math.round(baseInvVal),
      investmentDebt: Math.round(baseInvDebt),
      investmentEquity: Math.round(Math.max(0, baseInvVal - baseInvDebt)),
      totalPropertyValuation: Math.round(startTotalPropVal),
      totalDebt: Math.round(startTotalDebt),
      netEquity: Math.round(startNetEquity),
      superAssets: Math.round(baseSuperPropVal + baseSuperOtherVal),
      superDebt: Math.round(baseSuperDebt),
      superBalance: Math.round(startSuperNet),
      totalNetAssets: Math.round(startNetEquity + startSuperNet),
      annualGrossRent: Math.round(baseInvGrossRent),
      netRentalCashFlow: Math.round(
        baseInvGrossRent * 0.65 - baseInvDebt * currentInvRate,
      ),
      event: 'Baseline Year 0',
    });

    // Discrete monthly simulation rolled up to each year
    for (let yr = 1; yr <= forecastYears; yr++) {
      for (let m = 1; m <= 12; m++) {
        const totalMonth = (yr - 1) * 12 + m;

        // --- A. Owner-Occupied Monthly Loan Amortization ---
        if (ooDebt > 0) {
          const interest = ooDebt * ooMonthlyRate;
          ooTotalInterestPaid += interest;
          const totalPayment = ooContractualMonthly + extraMonthlyHomeLoan;
          const principalPaid = Math.min(ooDebt, Math.max(0, totalPayment - interest));
          ooDebt = Math.max(0, ooDebt - principalPaid);
        }

        // --- B. Investment Property Monthly Debt Reduction ---
        const curInvValMonth =
          baseInvVal * Math.pow(1 + invGrowth, totalMonth / 12) +
          (invAddlInvestment > 0 && totalMonth > 60
            ? invAddlInvestment * Math.pow(1 + invGrowth, (totalMonth - 60) / 12)
            : 0);
        const monthlyYieldCash = (curInvValMonth * invYieldImprovement) / 12;

        if (invDebt > 0) {
          const interest = invDebt * invMonthlyRate;
          invTotalInterestPaid += interest;
          if (invIsPI) {
            const totalPayment = invContractualPI + invExtraMonthly + monthlyYieldCash;
            const principalPaid = Math.min(invDebt, Math.max(0, totalPayment - interest));
            invTotalYieldCashToDebt += Math.min(monthlyYieldCash, principalPaid);
            invDebt = Math.max(0, invDebt - principalPaid);
          } else {
            // Interest-only: extra repayments + growing net yield cash + interest savings from lower rate
            const interestRateSavings = Math.max(
              0,
              ((currentInvRate - assumedInvRate) / 12) * invDebt,
            );
            const principalReduction = Math.min(
              invDebt,
              invExtraMonthly + monthlyYieldCash + interestRateSavings,
            );
            invTotalYieldCashToDebt += Math.min(monthlyYieldCash, principalReduction);
            invDebt = Math.max(0, invDebt - principalReduction);
          }
        }

        // --- C. Superannuation Monthly Growth & Loan Payoff ---
        superPropVal *= superMonthlyGrowthFactor;
        superOtherVal *= superMonthlyGrowthFactor;

        if (superDebt > 0) {
          const interest = superDebt * superMonthlyRate;
          const payoffNeeded = superDebt + interest;
          if (superAvailableMonthlyCash >= payoffNeeded) {
            const surplusCash = superAvailableMonthlyCash - payoffNeeded;
            superDebt = 0;
            superOtherVal += surplusCash;
          } else {
            superDebt = Math.max(0, superDebt + interest - superAvailableMonthlyCash);
          }
        } else {
          // Loan is repaid (or $0): redirect all available cash flow & contributions into investments
          superOtherVal += superAvailableMonthlyCash;
        }
      }

      const ooValYr = baseOoVal * Math.pow(1 + homeGrowth, yr);
      const invValYr =
        baseInvVal * Math.pow(1 + invGrowth, yr) +
        (invAddlInvestment > 0 && yr >= 5
          ? invAddlInvestment * Math.pow(1 + invGrowth, yr - 5)
          : 0);
      const invGrossRentYr = baseInvGrossRent * Math.pow(1 + rentGrowth, yr);

      const ooEquityYr = Math.max(0, ooValYr - ooDebt);
      const invEquityYr = Math.max(0, invValYr - invDebt);
      const totalPropValYr = ooValYr + invValYr;
      const totalDebtYr = ooDebt + invDebt;
      const netEquityYr = ooEquityYr + invEquityYr;

      const superAssetsYr = superPropVal + superOtherVal;
      const superNetYr = Math.max(0, superAssetsYr - superDebt);
      const totalNetAssetsYr = netEquityYr + superNetYr;

      yearByYear.push({
        year: yr,
        calendarYear: new Date().getFullYear() + yr,
        ownerOccupiedValuation: Math.round(ooValYr),
        ownerOccupiedDebt: Math.round(ooDebt),
        ownerOccupiedEquity: Math.round(ooEquityYr),
        investmentValuation: Math.round(invValYr),
        investmentDebt: Math.round(invDebt),
        investmentEquity: Math.round(invEquityYr),
        totalPropertyValuation: Math.round(totalPropValYr),
        totalDebt: Math.round(totalDebtYr),
        netEquity: Math.round(netEquityYr),
        superAssets: Math.round(superAssetsYr),
        superDebt: Math.round(superDebt),
        superBalance: Math.round(superNetYr),
        totalNetAssets: Math.round(totalNetAssetsYr),
        annualGrossRent: Math.round(invGrossRentYr),
        netRentalCashFlow: Math.round(
          invGrossRentYr * 0.65 - invDebt * assumedInvRate,
        ),
        event: null as string | null,
      });
    }

    const finalYear = yearByYear[yearByYear.length - 1];

    // =========================================================================
    // 1. OWNER-OCCUPIED DOWNSIZING AT RETIREMENT (PDF Pages 3, 7, 8)
    // =========================================================================
    let projectedDownsizerPrice = 0;
    let downsizeReleasedCapital = 0;
    let downsizeToSuper = 0;
    let downsizeToInvestedCapital = 0;

    if (downsizeEnabled && downsizeHomePriceToday > 0) {
      projectedDownsizerPrice = Math.round(
        downsizeHomePriceToday * Math.pow(1 + homeGrowth, forecastYears),
      );
      downsizeReleasedCapital = Math.max(
        0,
        finalYear.ownerOccupiedValuation -
          finalYear.ownerOccupiedDebt -
          projectedDownsizerPrice,
      );
      const maxSuperDownsize = 300000 * adultCount;
      downsizeToSuper = Math.min(downsizeReleasedCapital, maxSuperDownsize);
      downsizeToInvestedCapital = Math.max(0, downsizeReleasedCapital - downsizeToSuper);

      finalYear.event = `Downsizing at Year ${forecastYears}: Sold home ($${finalYear.ownerOccupiedValuation.toLocaleString()}), cleared debt ($${finalYear.ownerOccupiedDebt.toLocaleString()}), purchased replacement ($${projectedDownsizerPrice.toLocaleString()}); allocated $${downsizeToSuper.toLocaleString()} to Super and $${downsizeToInvestedCapital.toLocaleString()} to Personal Invested Capital.`;
    }

    // =========================================================================
    // 2. REVISED CGT CALCULATION AT RETIREMENT (PDF Page 15)
    // =========================================================================
    // Apply 50% CGT discount (formula-driven) to total capital gain and flat 30% tax rate (formula-driven)
    const invCostBase = baseInvPurchasePrice + invAddlInvestment;
    const totalCapitalGain = Math.max(0, finalYear.investmentValuation - invCostBase);
    const discountedCapitalGain = totalCapitalGain * (1 - cgtDiscountRate);
    const totalCgt = Math.round(discountedCapitalGain * cgtTaxRate);

    // =========================================================================
    // 3. PERSONAL INVESTED CAPITAL & RETIREMENT INCOME (PDF Pages 8, 15)
    // =========================================================================
    const netInvEquityAtRetirement = Math.max(
      0,
      finalYear.investmentValuation - finalYear.investmentDebt,
    );
    const projectedInvestedCapital = Math.round(
      Math.max(0, netInvEquityAtRetirement - totalCgt + downsizeToInvestedCapital),
    );

    // Global investment return (5% p.a.) less income tax (30%) => 3.5% net p.a.
    const netReturnRate = investmentReturn * (1 - incomeTaxRate);
    const projectedInvestedCapitalIncome = Math.round(
      projectedInvestedCapital * netReturnRate,
    );

    // =========================================================================
    // 4. SUPERANNUATION RETIREMENT POSITION & INCOME (PDF Page 19)
    // =========================================================================
    const totalSuperAtRetirement = Math.round(
      finalYear.superBalance + downsizeToSuper,
    );
    // 5% investment return, 0% retirement-phase earnings tax
    const superPensionIncome = Math.round(totalSuperAtRetirement * investmentReturn);

    // Total Projected After-Tax Income & Post-CGT Total Assets in Retirement
    const totalProjectedAfterTaxIncomeAtRetirement = Math.round(
      projectedInvestedCapitalIncome + superPensionIncome,
    );
    const effectiveHomeAssetAtRetirement =
      downsizeEnabled && downsizeHomePriceToday > 0
        ? Math.min(finalYear.ownerOccupiedEquity, projectedDownsizerPrice)
        : finalYear.ownerOccupiedEquity;
    const totalAssetsAtRetirement = Math.round(
      effectiveHomeAssetAtRetirement +
        projectedInvestedCapital +
        totalSuperAtRetirement,
    );

    const incomeSurplusOrShortfall =
      totalProjectedAfterTaxIncomeAtRetirement - targetIncome;

    return {
      levers: {
        forecastYears,
        homeGrowthRate: homeGrowth,
        propertyGrowthRate: invGrowth,
        rentalGrowthRate: rentGrowth,
        inflationRate: levers.inflationRate || 0.025,
        superReturnRate: superReturn,
        extraMonthlyHomeLoanRepayment: extraMonthlyHomeLoan,
        homeInterestRate: assumedHomeRate,
        invInterestRate: assumedInvRate,
        invExtraMonthlyRepayment: invExtraMonthly,
        invAddlInvestment,
        superInterestRate: assumedSuperRate,
        superExtraMonthlyContrib: superMonthlyContrib,
        downsizeEnabled,
        downsizeYearOffset: downsizeYear,
        downsizeNetProceedsToSuper: downsizeToSuper,
        targetRetirementIncomeAfterTax: targetIncome,
        netYield,
        forecastCpi,
        cgtDiscountRate,
        cgtTaxRate,
        investmentReturn,
        incomeTaxRate,
        downsizeHomePriceToday,
      },
      heroOutputs: {
        totalProjectedAfterTaxIncomeAtRetirement,
        targetRetirementIncomeAfterTax: targetIncome,
        incomeSurplusOrShortfall,
        isTargetMet: incomeSurplusOrShortfall >= 0,
        totalAssetsAtRetirement,
        totalSuperAtRetirement,
        projectedSuperAssetsBeforeDebt: finalYear.superAssets,
        projectedSuperDebtAtRetirement: finalYear.superDebt,
        totalPropertyValuationAtRetirement: finalYear.totalPropertyValuation,
        totalDebtAtRetirement: finalYear.totalDebt,
        totalNetEquityAtRetirement: finalYear.netEquity,
        projectedHomeValueAtRetirement: finalYear.ownerOccupiedValuation,
        projectedHomeDebtAtRetirement: finalYear.ownerOccupiedDebt,
        projectedDownsizerPrice,
        ooContractualMonthlyRepayment: Math.round(ooContractualMonthly),
        ooTotalInterestPaid: Math.round(ooTotalInterestPaid),
        invTotalYieldCashToDebt: Math.round(invTotalYieldCashToDebt),
        invTotalInterestPaid: Math.round(invTotalInterestPaid),
        projectedInvestedCapital,
        projectedInvestedCapitalIncome,
        superPensionIncome,
        totalCapitalGain: Math.round(totalCapitalGain),
        discountedCapitalGain: Math.round(discountedCapitalGain),
        totalCgtAtRetirement: totalCgt,
        downsizeReleasedCapital: Math.round(downsizeReleasedCapital),
        downsizeToSuper: Math.round(downsizeToSuper),
        downsizeToInvestedCapital: Math.round(downsizeToInvestedCapital),
      },
      yearByYearProjections: yearByYear,
      methodologyDisclosures:
        'DISCLAIMER: Projections are illustrative models based on adviser-entered assumptions (property growth, interest rates, net yield, super returns, CGT discount, and debt reduction). They do not guarantee future investment returns, taxation laws, or interest rates.',
    };
  }

  async getScenario(adviserId: string, reviewId: string) {
    const review = await this.getReviewWithHousehold(adviserId, reviewId);
    const baseline = this.extractBaselines(review);

    const saved = review.futureOutlook;
    const assumptions = (saved?.assumptionsJson as any) || {};

    const levers: FutureOutlookLeversDto = {
      forecastYears: saved?.forecastYears || 20,
      homeGrowthRate:
        assumptions.homeGrowthRate !== undefined
          ? assumptions.homeGrowthRate
          : 0.03,
      propertyGrowthRate: saved ? Number(saved.propertyGrowthRate) : 0.06,
      rentalGrowthRate: saved ? Number(saved.rentalGrowthRate) : 0.035,
      inflationRate: saved ? Number(saved.inflationRate) : 0.025,
      superReturnRate: saved ? Number(saved.superReturnRate) : 0.06,
      extraMonthlyHomeLoanRepayment: saved
        ? Number(saved.extraMonthlyHomeLoanRepayment)
        : 800,
      homeInterestRate:
        assumptions.homeInterestRate !== undefined
          ? assumptions.homeInterestRate
          : baseline.ooInterestRate,
      invInterestRate:
        assumptions.invInterestRate !== undefined
          ? assumptions.invInterestRate
          : baseline.invInterestRate,
      invExtraMonthlyRepayment:
        assumptions.invExtraMonthlyRepayment !== undefined
          ? assumptions.invExtraMonthlyRepayment
          : 0,
      invAddlInvestment:
        assumptions.invAddlInvestment !== undefined
          ? assumptions.invAddlInvestment
          : 0,
      superInterestRate:
        assumptions.superInterestRate !== undefined
          ? assumptions.superInterestRate
          : baseline.superPropInterestRate,
      superExtraMonthlyContrib:
        assumptions.superExtraMonthlyContrib !== undefined
          ? assumptions.superExtraMonthlyContrib
          : Math.round(baseline.annualSuperContrib / 12),
      downsizeEnabled: saved ? saved.downsizeEnabled : false,
      downsizeYearOffset: saved?.downsizeYearOffset || 20,
      downsizeNetProceedsToSuper: saved
        ? Number(saved.downsizeNetProceedsToSuper)
        : 0,
      targetRetirementIncomeAfterTax: saved
        ? Number(saved.targetRetirementIncomeAfterTax)
        : 60000,
      netYield:
        assumptions.netYield !== undefined
          ? assumptions.netYield
          : baseline.baselineNetYield,
      forecastCpi:
        assumptions.forecastCpi !== undefined ? assumptions.forecastCpi : 0.030,
      cgtDiscountRate:
        assumptions.cgtDiscountRate !== undefined
          ? assumptions.cgtDiscountRate
          : 0.50,
      cgtTaxRate:
        assumptions.cgtTaxRate !== undefined ? assumptions.cgtTaxRate : 0.30,
      taxReformDate: assumptions.taxReformDate || '1/7/2027',
      investmentReturn:
        assumptions.investmentReturn !== undefined
          ? assumptions.investmentReturn
          : 0.05,
      incomeTaxRate:
        assumptions.incomeTaxRate !== undefined
          ? assumptions.incomeTaxRate
          : 0.30,
      downsizeHomePriceToday:
        assumptions.downsizeHomePriceToday !== undefined
          ? assumptions.downsizeHomePriceToday
          : 0,
    };

    return this.calculateProjections(baseline, levers);
  }

  async simulate(adviserId: string, reviewId: string, levers: FutureOutlookLeversDto) {
    const review = await this.getReviewWithHousehold(adviserId, reviewId);
    const baseline = this.extractBaselines(review);
    return this.calculateProjections(baseline, levers);
  }

  async saveScenario(adviserId: string, reviewId: string, dto: FutureOutlookLeversDto) {
    await this.getReviewWithHousehold(adviserId, reviewId);

    const assumptionsJson = {
      homeGrowthRate: dto.homeGrowthRate,
      homeInterestRate: dto.homeInterestRate,
      invInterestRate: dto.invInterestRate,
      invExtraMonthlyRepayment: dto.invExtraMonthlyRepayment,
      invAddlInvestment: dto.invAddlInvestment,
      superInterestRate: dto.superInterestRate,
      superExtraMonthlyContrib: dto.superExtraMonthlyContrib,
      netYield: dto.netYield,
      forecastCpi: dto.forecastCpi,
      cgtDiscountRate: dto.cgtDiscountRate ?? 0.5,
      cgtTaxRate: dto.cgtTaxRate,
      taxReformDate: dto.taxReformDate || '1/7/2027',
      investmentReturn: dto.investmentReturn,
      incomeTaxRate: dto.incomeTaxRate,
      downsizeHomePriceToday: dto.downsizeHomePriceToday,
    };

    return this.prisma.futureOutlookScenario.upsert({
      where: { annualReviewId: reviewId },
      create: {
        annualReviewId: reviewId,
        forecastYears: dto.forecastYears || 20,
        propertyGrowthRate: dto.propertyGrowthRate !== undefined ? dto.propertyGrowthRate : 0.06,
        rentalGrowthRate: dto.rentalGrowthRate !== undefined ? dto.rentalGrowthRate : 0.035,
        inflationRate: dto.inflationRate !== undefined ? dto.inflationRate : 0.025,
        superReturnRate: dto.superReturnRate !== undefined ? dto.superReturnRate : 0.06,
        extraMonthlyHomeLoanRepayment: dto.extraMonthlyHomeLoanRepayment || 0,
        downsizeEnabled: dto.downsizeEnabled || false,
        downsizeYearOffset: dto.downsizeYearOffset || 20,
        downsizeNetProceedsToSuper: dto.downsizeNetProceedsToSuper || 0,
        targetRetirementIncomeAfterTax: dto.targetRetirementIncomeAfterTax || 60000,
        assumptionsJson,
      },
      update: {
        forecastYears: dto.forecastYears,
        propertyGrowthRate: dto.propertyGrowthRate,
        rentalGrowthRate: dto.rentalGrowthRate,
        inflationRate: dto.inflationRate,
        superReturnRate: dto.superReturnRate,
        extraMonthlyHomeLoanRepayment: dto.extraMonthlyHomeLoanRepayment,
        downsizeEnabled: dto.downsizeEnabled,
        downsizeYearOffset: dto.downsizeYearOffset,
        downsizeNetProceedsToSuper: dto.downsizeNetProceedsToSuper,
        targetRetirementIncomeAfterTax: dto.targetRetirementIncomeAfterTax,
        assumptionsJson,
      },
    });
  }

  private extractBaselines(review: any) {
    let ooVal = 0;
    let ooDebt = 0;
    let ooPurchasePrice = 0;
    let ooRateWeightedSum = 0;
    let ooTermWeightedSum = 0;

    let invVal = 0;
    let invDebt = 0;
    let invGrossRent = 0;
    let invExpenses = 0;
    let invPurchasePrice = 0;
    let invRateWeightedSum = 0;
    let invTermWeightedSum = 0;
    let invPIDebt = 0;

    let superPropVal = 0;
    let superPropDebt = 0;
    let superPropRateWeightedSum = 0;
    let superPropNetCashFlow = 0;

    for (const prop of review.household.properties) {
      const snap =
        review.propertySnapshots.find(
          (s: any) => s.propertyId === prop.id && s.snapshotPoint === 'REVIEW_DATE',
        ) ||
        review.propertySnapshots.find((s: any) => s.propertyId === prop.id) ||
        null;
      const val = snap ? Number(snap.valuation) : Number(prop.currentValuation || prop.purchasePrice);
      const purchasePrice = Number(prop.purchasePrice || 0);
      const grossRent = snap
        ? Number(snap.annualGrossRent || Number(snap.weeklyRent || 0) * 52)
        : Number(prop.weeklyRent || 0) * 52;
      const propExp = snap
        ? Number(snap.councilRates || 0) +
          Number(snap.waterRates || 0) +
          Number(snap.insurance || 0) +
          Number(snap.propertyManagementFees || 0) +
          Number(snap.repairsMaintenance || 0) +
          Number(snap.landTax || 0) +
          Number(snap.strataFees || 0) +
          Number(snap.otherExpenses || 0)
        : 0;
      const effectiveExp = propExp > 0 ? propExp : grossRent * 0.18;

      const isSmsfProp =
        prop.entity?.type === 'SMSF' ||
        `${prop.entity?.name || ''} ${prop.owner1 || ''} ${prop.purposeDisplay || ''}`
          .toUpperCase()
          .includes('SMSF');
      const fallbackLoanRate = isSmsfProp ? 0.075 : 0.065;

      let propDebt = 0;
      let propRateSum = 0;
      let propTermSum = 0;
      let propPIDebt = 0;

      for (const loan of prop.loans) {
        const ls =
          review.loanSnapshots.find(
            (s: any) => s.loanId === loan.id && s.snapshotPoint === 'REVIEW_DATE',
          ) || review.loanSnapshots.find((s: any) => s.loanId === loan.id);
        const bal = ls ? Number(ls.loanBalance) : 0;
        const offset = ls ? Number(ls.offsetBalance) : 0;
        const netLoan = Math.max(0, bal - offset);
        const rate = this.normalizeRate(
          ls && Number(ls.interestRate) > 0 ? Number(ls.interestRate) : undefined,
          fallbackLoanRate,
        );
        const remTerm = this.parseRemainingTermYears(loan.maturityDate, 29);
        const repType = `${loan.repaymentType || ''} ${loan.loanType || ''}`.toUpperCase();
        const isPI = repType.includes('P&I') || repType.includes('PRINCIPAL');

        propDebt += netLoan;
        propRateSum += netLoan * rate;
        propTermSum += netLoan * remTerm;
        if (isPI) propPIDebt += netLoan;
      }

      if (prop.type === 'OWNER_OCCUPIED') {
        ooVal += val;
        ooDebt += propDebt;
        ooPurchasePrice += purchasePrice;
        ooRateWeightedSum += propRateSum;
        ooTermWeightedSum += propTermSum;
      } else if (isSmsfProp) {
        superPropVal += val;
        superPropDebt += propDebt;
        superPropRateWeightedSum += propRateSum;
        superPropNetCashFlow += Math.max(0, grossRent - effectiveExp);
      } else {
        invVal += val;
        invDebt += propDebt;
        invGrossRent += grossRent;
        invExpenses += effectiveExp;
        invPurchasePrice += purchasePrice;
        invRateWeightedSum += propRateSum;
        invTermWeightedSum += propTermSum;
        invPIDebt += propPIDebt;
      }
    }

    let superOtherBalance = 0;
    let annualSuperContrib = 0;
    for (const member of review.household.members || []) {
      superOtherBalance += Number(member.currentSuperBalance || 0);
      annualSuperContrib += Number(member.annualSuperContribution || 0);
    }
    if (superOtherBalance === 0 && Array.isArray(review.household.entities)) {
      for (const ent of review.household.entities) {
        superOtherBalance += Number(ent.superBalance || 0);
      }
    }

    const baselineNetYield =
      invVal > 0 && invGrossRent > 0
        ? Math.max(0, invGrossRent - invExpenses) / invVal
        : 0.035;

    const adultCount = Math.max(1, review.household.members?.length || 2);
    const ooInterestRate = ooDebt > 0 ? ooRateWeightedSum / ooDebt : 0.065;
    const ooRemainingTermYears = ooDebt > 0 ? Math.round(ooTermWeightedSum / ooDebt) : 29;
    const invInterestRate = invDebt > 0 ? invRateWeightedSum / invDebt : 0.065;
    const invRemainingTermYears = invDebt > 0 ? Math.round(invTermWeightedSum / invDebt) : 29;
    const superPropInterestRate =
      superPropDebt > 0 ? superPropRateWeightedSum / superPropDebt : 0.065;

    return {
      ooValuation: ooVal,
      ooDebt,
      ooPurchasePrice,
      ooInterestRate,
      ooRemainingTermYears,
      invValuation: invVal,
      invDebt,
      invGrossRent,
      invExpenses,
      invPurchasePrice,
      invInterestRate,
      invRemainingTermYears,
      invIsPI: invDebt > 0 && invPIDebt > invDebt / 2,
      baselineNetYield,
      adultCount,
      superPropValuation: superPropVal,
      superPropDebt,
      superPropInterestRate,
      superPropNetCashFlow,
      superOtherBalance,
      superBalance: superPropVal + superOtherBalance - superPropDebt,
      annualSuperContrib,
      avgInterestRate: invInterestRate,
    };
  }
}
