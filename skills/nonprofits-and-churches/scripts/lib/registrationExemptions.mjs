// Mathproven agent tools 0.1.11. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  REF_US_STATES_DC,
  refCheckTable,
  refMemberName
} from "./sourced.mjs";
import {
  CheckList,
  formatUSD,
  parseAmount,
  toDecimal
} from "./money.mjs";

// packages/core/src/nonprofit/registrationExemptions.ts
var NP_EX_SCOPE_WORDS = {
  all: "from all sources",
  "in-state": "raised in the state only",
  unstated: "from where not stated"
};
var CHECKED = "2026-12-03";
function th(code, citation, sourceUrl, t, summary, exemptFiling, classes, notes, checkedOn = CHECKED) {
  return {
    code,
    citation,
    sourceUrl,
    checkedOn,
    status: "threshold",
    threshold: {
      amount: parseAmount(t.amount),
      atAmountUnder: t.under === "or-less",
      words: t.words,
      measure: t.measure,
      scope: t.scope,
      countsMore: t.countsMore ?? false,
      period: t.period,
      conditions: t.conditions ?? "",
      whenPassed: t.whenPassed ?? ""
    },
    summary,
    exemptFiling,
    classes,
    notes
  };
}
function noThreshold(code, citation, sourceUrl, summary, exemptFiling, classes, notes, checkedOn = CHECKED) {
  return { code, citation, sourceUrl, checkedOn, status: "no-threshold", threshold: null, summary, exemptFiling, classes, notes };
}
function notCompared(code, citation, sourceUrl, summary, exemptFiling, classes, notes, checkedOn = CHECKED) {
  return { code, citation, sourceUrl, checkedOn, status: "not-compared", threshold: null, summary, exemptFiling, classes, notes };
}
function noRegistration(code, citation, sourceUrl, notes) {
  return { code, citation, sourceUrl, checkedOn: "2026-11-12", status: "none", threshold: null, summary: "No charity registration in the source read, so no exemption to claim.", exemptFiling: "", classes: [], notes };
}
var ROWS = [
  th(
    "AK",
    "AS 45.68; 9 AAC 12.010; Department of Law, Charitable Organization Registration",
    "https://law.alaska.gov/department/civil/consumer/charityreg.html",
    { amount: "5000", under: "or-less", words: "in excess of $5,000 annually", measure: "contributions, not counting government grants", scope: "unstated", period: "in the year", conditions: "No paid employees or board members. Or, as a second test: gifts from no more than 10 people a year." },
    "Exempt while contributions (less government grants) stay at or under $5,000 a year, with no paid staff or board.",
    "A Notice of Exemption, filed once online; no fee is stated.",
    ["churches and religious organizations not required to file the federal annual return", "candidates, parties, and political committees", "organizations holding a current gaming permit"],
    "Read on the Department of Law’s page; the statute itself was not opened."
  ),
  th(
    "AL",
    "Code of Ala. § 13A-9-71(f)(7)",
    "https://www.alabamaag.gov/wp-content/uploads/2026/05/File-Consumer-Alabama-Charitable-Code.pdf",
    { amount: "25000", under: "or-less", words: "in excess of twenty-five thousand dollars ($25,000) during a fiscal year", measure: "contributions", scope: "unstated", period: "in the fiscal year", conditions: "It does not intend to receive more, and all its fundraising is done by unpaid people.", whenPassed: "The source has registration with the Attorney General due within 30 days after contributions pass $25,000." },
    "Exempt while contributions stay at or under $25,000 in the fiscal year, with unpaid fundraising.",
    "None stated in the statute.",
    ["schools and their foundations", "religious organizations", "political organizations", "fraternal, patriotic, social, alumni, and historical organizations", "civic groups soliciting only members", "appeals for a named person up to $10,000, all passed on", "charities funded by a community chest, with other gifts up to $25,000", "local veterans posts and volunteer fire, ambulance, and rescue squads, with unpaid fundraising"],
    "Read in the Attorney General’s copy of the Code (the legislature’s code site did not open)."
  ),
  th(
    "AR",
    "Ark. Code § 4-28-404; Secretary of State, Charitable Registration in Arkansas",
    "https://www.sos.arkansas.gov/uploads/SoS_-CharitableRegistrationInArkansas.pdf",
    { amount: "25000", under: "or-less", words: "contributions in excess of $25,000 during a calendar year", measure: "contributions", scope: "unstated", period: "in the calendar year", conditions: "All its work, fundraising included, is unpaid, and no officer or member gets its assets or income." },
    "Exempt while contributions stay at or under $25,000 in the calendar year, all work unpaid.",
    "An Exempt Organization Verification (Form EX-01) emailed to the Secretary of State with the IRS letter and articles; no fee is stated.",
    ["tax-exempt religious organizations (Form EX-01)", "parent-teacher associations and accredited schools (Form EX-01)", "candidates, parties, and political committees (Form EX-01)", "government bodies (Form EX-01)", "licensed nonprofit hospitals (Form EX-01)"],
    "Read on the Secretary of State’s guide; the statute itself was not opened."
  ),
  noThreshold(
    "CA",
    "Cal. Gov. Code §§ 12583, 12585(a); Cal. Code Regs. tit. 11, §§ 300.1, 300.2",
    "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=GOV&sectionNum=12583",
    "No money threshold: a charity registers within 30 days after it first receives property.",
    "The Registry reviews an exemption request case by case, sent through its initial registration contact form; no fee is stated.",
    ["government bodies", "religious corporations and organizations holding property for religious purposes", "regulated cemetery corporations", "political committees", "charities run mainly as a religious organization, school, hospital, or licensed health plan"],
    "California’s duty attaches to holding charitable assets, not only to soliciting. The Registry’s initial registration page (https://oag.ca.gov/charities/initial-reg) was read too."
  ),
  notCompared(
    "CO",
    "C.R.S. § 6-16-104(6); Secretary of State, Charities FAQs: Registration",
    "https://coloradosos.gov/pubs/charities/FAQ/registration.html",
    "Exempt while gross revenue from all sources, less grants from governments and 501(c)(3) organizations, stays at or under $25,000 in the fiscal year.",
    "None needed; claiming the exemption is optional, except that an exempt charity using a paid solicitor files a claim.",
    ["organizations with gifts from no more than ten people in the fiscal year", "churches exempt from filing Form 990", "political parties, candidates, and committees", "organizations soliciting only members", "appeals for a named person or family"],
    "Not compared: Colorado counts gross revenue less certain grants, not contributions. Read on the Secretary of State’s questions pages (with https://www.coloradosos.gov/pubs/charities/FAQ/exemption.html); the statute was not opened."
  ),
  th(
    "CT",
    "Conn. Gen. Stat. § 21a-190d(6); § 21a-190b(a)",
    "https://www.cga.ct.gov/current/pub/chap_419d.htm",
    { amount: "50000", under: "less-than", words: "normally receives less than fifty thousand dollars [$50,000] in contributions annually", measure: "contributions", scope: "unstated", period: "in a normal year (the statute does not define it)", conditions: "No one is paid mainly to solicit." },
    "Exempt while contributions are normally under $50,000 a year and no one is paid mainly to solicit.",
    "Before soliciting, the information the department asks for to back the exemption, on its form; no fee is stated.",
    ["religious corporations, institutions, and societies", "parent-teacher associations and accredited schools", "licensed nonprofit hospitals", "government bodies", "people soliciting only for these"],
    "The statute says “normally” without defining it, so one year’s figure is only a guide."
  ),
  notCompared(
    "DC",
    "D.C. Code § 44-1703(b) to (d); Department of Licensing and Consumer Protection, Charitable Services",
    "https://code.dccouncil.gov/us/dc/council/code/sections/44-1703",
    "The code caps any exemption the Mayor grants by regulation at $25,000 a calendar year in money or property, adjusted for inflation; the rule that sets the exemption was not found.",
    "The department lists a Charitable Exempt license with no fee, applied for online with an affidavit of federal tax exemption.",
    ["solicitations only for a tax-exempt church or religious body (the chapter does not apply)", "solicitations only for the American National Red Cross", "solicitations only among the soliciting body’s members"],
    "Not compared: the $25,000 figure only caps exemptions set by regulation, the code page’s notes disagree on whether it replaced the older $1,500, and the regulation was not read. The department’s page (https://dlcp.dc.gov/page/charitable-services-business-0) was read too."
  ),
  th(
    "FL",
    "Fla. Stat. § 496.406(1)(d), (2); § 496.403",
    "https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0400-0499/0496/Sections/0496.406.html",
    { amount: "50000", under: "less-than", words: "less than $50,000 in total contributions during a fiscal year", measure: "total contributions", scope: "unstated", period: "in the fiscal year", conditions: "Fundraising is done by unpaid volunteers, members, or officers, and no officer, member, or paid fundraiser gets its assets or income.", whenPassed: "The source has registration due within 30 days after contributions reach $50,000." },
    "Exempt while total contributions stay under $50,000 in the fiscal year, with unpaid fundraising.",
    "A yearly filing before soliciting, on the department’s forms, with a financial statement or Form 990; no fee is stated.",
    ["appeals for a named person, all passed on", "organizations soliciting only members", "federally chartered veterans units", "bona fide religious institutions, schools, and government bodies (the act does not apply)", "blood establishments (the act does not apply)"],
    "The organization carries the burden of showing the exemption. Section 496.403 (https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0400-0499/0496/Sections/0496.403.html) was read too."
  ),
  th(
    "GA",
    "O.C.G.A. § 43-17-9(a)(5); Ga. Comp. R. & Regs. 590-9-6",
    "https://sos.ga.gov/sites/default/files/2022-01/exemptions.pdf",
    { amount: "25000", under: "less-than", words: "less than $25,000.00 for both the immediately preceding and current calendar years", measure: "total revenue from contributions", scope: "unstated", period: "in the current calendar year, and in the one before it", conditions: "No agreement with a paid solicitor; the year before must be under $25,000 too." },
    "Exempt while contributions stay under $25,000 this calendar year and last, with no paid solicitor.",
    "None stated.",
    ["schools and organizations run with them", "trade and professional associations not soliciting the public", "fraternal, civic, and social groups soliciting only members by unpaid people", "appeals for a named person", "religious organizations", "political parties, candidates, and committees", "local affiliates of a registered or exempt parent"],
    "Read in the Secretary of State’s printout of the statute, current through the 2016 session; later changes were not checked. The rule (https://rules.sos.ga.gov/gac/590-9-6) was read too. The page compares this year only."
  ),
  notCompared(
    "HI",
    "HRS § 467B-11.5(8); § 467B-2.1(a)",
    "https://data.capitol.hawaii.gov/hrscurrent/Vol10_Ch0436-0474/HRS0467B/HRS_0467B-0011_0005.htm",
    "Exempt, once the department approves an application, while contributions normally stay under $25,000 a year, averaged over the three fiscal years before, with no professional solicitor or counsel.",
    "An application for exemption, which the department must approve; no fee is stated.",
    ["religious organizations exempt from filing Form 990", "parent-teacher associations", "accredited schools and the 501(c)(3)s tied to them", "licensed nonprofit hospitals", "government agencies"],
    "Not compared: Hawaii averages three years, not one. Every Hawaii public benefit corporation registers (§ 467B-2.1), and the text read does not settle how the exemption meets that."
  ),
  notCompared(
    "IL",
    "225 ILCS 460/3(a)(2); Attorney General, Charitable Organization registration instructions (Form CO.REG.INS)",
    "https://www.ilga.gov/legislation/ilcs/fulltext.asp?DocName=022504600K3",
    "Contributions not in excess of $15,000 in a 12-month period ending December 31 exempt a charity from the annual reports only; it still files the first registration.",
    "The first registration, with its $15 fee; a religious organization files Form CO-3.",
    ["religious organizations and their affiliated agencies (exempt from reports after registering)", "state universities, accredited schools, their foundations, and libraries", "groups soliciting only their members", "appeals for a named person, with unpaid fundraisers", "volunteer fire organizations, with unpaid members", "federally chartered veterans organizations", "parent-teacher groups for a named school, unpaid, up to $50,000 a year"],
    "Not compared: the $15,000 figure exempts from the yearly reports, not from registering, so it is not a registration threshold."
  ),
  th(
    "KS",
    "K.S.A. 17-1762(d); 17-1763(a)",
    "https://www.ksrevisor.gov/statutes/chapters/ch17/017_017_0062.html",
    { amount: "10000", under: "or-less", words: "does not actually receive contributions in excess of $10,000", measure: "contributions", scope: "unstated", period: "in the tax period", conditions: "It does not intend to receive more, and all its fundraising is done by unpaid people.", whenPassed: "The source has registration with the Attorney General due within 30 days after the end of the tax period." },
    "Exempt while contributions stay at or under $10,000 in the tax period and fundraising is unpaid.",
    "None named for this exemption.",
    ["accredited schools, school districts, their foundations, and Kansas libraries (yearly financial report to the Attorney General)", "religious organizations and their charitable, hospital, and educational arms", "groups soliciting only their members", "appeals for a named person, with unpaid fundraisers", "community chests and united funds, and charities they fund", "charities soliciting no more than 100 people", "volunteer fire organizations", "licensed nonprofit medical care facilities and mental health centers"],
    "A separate exemption covers a charity whose gifts come from 100 people or fewer, whatever the amount."
  ),
  noThreshold(
    "KY",
    "KRS 367.657(1); KRS 367.660",
    "https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=35032",
    "No money threshold: registering is filing a copy of the federal Form 990 with the Attorney General before soliciting.",
    "None named.",
    ["solicitations of members and their families only", "religious organizations soliciting for religious purposes", "regulated schools soliciting alumni, faculty, students, and families", "student groups and parent-teacher associations approved by their school"],
    "Exemptions are by kind of solicitation, not by size. The Attorney General’s registration page (https://ag.ky.gov/Resources/Consumer-Resources/charity/Pages/registration.aspx) was read too."
  ),
  noThreshold(
    "LA",
    "La. R.S. 51:1901 and following; Attorney General, Charities",
    "https://ag.louisiana.gov/Charities",
    "No money threshold on the Attorney General’s page, which says only charities that use a professional solicitor register.",
    "An exempt charity applies with the Attorney General’s Charitable Exemption Form; no fee is stated.",
    ["religious institutions", "state-recognized educational institutions", "hospitals organized under Louisiana law", "voluntary health organizations"],
    "The rule the Attorney General cites for the exemptions (La. Admin. Code tit. 16, pt. III, § 515) was not read."
  ),
  th(
    "MA",
    "M.G.L. c. 68, § 20",
    "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXI/Chapter68/Section20",
    { amount: "5000", under: "or-less", words: "in excess of five thousand dollars [$5,000] during a calendar year", measure: "contributions from the public", scope: "unstated", period: "in the calendar year", conditions: "All its work, fundraising included, is done by unpaid people, and no officer or member gets its assets or income. Or, as a second test: gifts from no more than ten people in the year.", whenPassed: "The source has registration and a report due within 30 days after contributions pass $5,000." },
    "Exempt from the solicitation certificate while contributions stay at or under $5,000 in the calendar year and all work is unpaid.",
    "None named in the section.",
    ["religious organizations and their affiliated charitable agencies"],
    "This is the solicitation certificate of chapter 68 only. The yearly registration and filing with the Attorney General under c. 12, §§ 8E and 8F is separate, and its exemptions were not read."
  ),
  th(
    "MD",
    "Md. Code, Bus. Reg. § 6-102(c); Secretary of State, Registering a Charity",
    "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gbr&section=6-102&enactments=false",
    { amount: "25000", under: "or-less", words: "does not receive more than $25,000 in charitable contributions", measure: "charitable contributions from the public (the Secretary of State also counts grants and gross special-event revenue)", scope: "unstated", countsMore: true, period: "in the year (the Secretary of State’s page: the last completed fiscal year)", conditions: "It does not use a professional solicitor." },
    "Exempt from the registration statement while contributions stay at or under $25,000 and no professional solicitor is used.",
    "The Secretary of State’s page asks a charity under $25,000 for a yearly Exempt Organization Fund-Raising Notice, with no fee.",
    ["volunteer fire, rescue, and ambulance organizations", "appeals for a named person", "religious organizations and their schools with federal tax-exempt status (a written request)", "solicitation of members only (a written request)", "organizations funded only by companies and private foundations"],
    "The Secretary of State counts more than contributions, so a total of contributions alone does not settle it. The two sources draw the line differently: the statute exempts “not more than $25,000” (so $25,000 itself is under), the Secretary of State’s page says “less than $25,000”. The page follows the statute. Its page: https://sos.maryland.gov/Charity/Pages/Registering-Charity.aspx."
  ),
  th(
    "ME",
    "9 M.R.S. § 5006(1)(D)",
    "https://legislature.maine.gov/statutes/9/title9sec5006.html",
    { amount: "35000", under: "or-less", words: "in excess of $35,000 during a calendar year", measure: "contributions from the public", scope: "unstated", period: "in the calendar year", conditions: "No professional solicitor, and no officer or member gets its assets or income. Or, as a second test: gifts from no more than 35 people in the year.", whenPassed: "The source has a license due within 30 days after contributions reach $35,000 or givers reach 35." },
    "Exempt from the license while contributions stay at or under $35,000 in the calendar year (or gifts come from 35 people or fewer).",
    "None: the subsections that called for an exemption statement are repealed.",
    ["organizations soliciting mainly members, with no professional solicitor", "appeals for a named person", "approved or accredited schools and their student groups", "nonprofit charitable hospitals", "free clinics"],
    "Maine licenses charities rather than registering them. The licensing office’s page was not read."
  ),
  th(
    "MI",
    "MCL 400.283(b)",
    "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-400-283",
    { amount: "25000", under: "or-less", words: "does not actually receive contributions of more than $25,000.00 during any 12-month period", measure: "contributions", scope: "unstated", period: "in any 12-month period", conditions: "It does not intend to receive more, all its fundraising is unpaid, and its last financial statement is open to members and the public.", whenPassed: "The source has registration due within 30 days after the fiscal year’s contributions pass $25,000." },
    "Exempt while contributions stay at or under $25,000 in any 12 months, with unpaid fundraising.",
    "None named.",
    ["appeals for a named person, with unpaid fundraisers", "solicitation of members, directors, trustees, and their families only", "schools certified by the state board of education", "federally incorporated veterans organizations", "organizations funded only by a registered charity", "licensed hospitals and their foundations", "licensed child and family agencies"],
    "No religious class appears in this section; the definitions were not read. The Attorney General’s page was not read for this table."
  ),
  th(
    "MN",
    "Minn. Stat. § 309.515, subds. 1(a) and 2",
    "https://www.revisor.mn.gov/statutes/cite/309.515",
    { amount: "25000", under: "or-less", words: "total contributions in excess of $25,000", measure: "total contributions from the public, within or outside the state", scope: "all", period: "in the accounting year last ended", conditions: "It does not plan to receive more, all its work is unpaid, no officer gets its assets or income, and it uses no professional fundraiser." },
    "Exempt while total contributions from everywhere stay at or under $25,000 in the last accounting year, all work unpaid.",
    "None named; a charity that uses a professional fundraiser registers and files reports.",
    ["religious societies exempt from the federal annual return", "state-supervised or accredited schools", "societies soliciting only voting members", "appeals for a named person", "private foundations soliciting no more than 100 people"],
    "Contributions count whether raised in Minnesota or elsewhere, including those others solicit and pass on and community chest allocations. Lawful gambling prize costs are left out of the count."
  ),
  noThreshold(
    "MO",
    "RSMo § 407.456",
    "https://revisor.mo.gov/main/OneSection.aspx?section=407.456",
    "No money threshold; the statute exempts organizations by class, among them federal 501(c)(3), (c)(7), and (c)(8) organizations with no private benefit.",
    "None in the statute; the rules were not read.",
    ["federal 501(c)(3), (c)(7), and (c)(8) organizations with no private benefit", "religious organizations", "schools and their foundations", "groups soliciting only members", "hospitals and auxiliaries without a paid fundraiser", "political solicitations under chapter 130"],
    "The 501(c)(3) class reaches most charities. The Attorney General’s rules (15 CSR 60), which may ask for an exemption filing, were not read."
  ),
  th(
    "MS",
    "Miss. Code § 79-11-505(1)(d) and (2); Mississippi Charities Act Rules, Rule 2.07",
    "https://sos.ms.gov/content/documents/sec_char/MS%20Regulation%20of%20Charitable%20Solicitations7_2024.pdf",
    { amount: "25000", under: "or-less", words: "does not actually receive contributions in excess of Twenty-five Thousand Dollars [$25,000]", measure: "contributions", scope: "unstated", period: "in any 12 months ending June 30", conditions: "All its fundraising is done by unpaid people.", whenPassed: "The source has registration and a report due within 30 days after contributions pass $25,000." },
    "Exempt while contributions stay at or under $25,000 in the 12 months ending June 30, with unpaid fundraising.",
    "A Notice of Exemption online before soliciting, with a $50 fee (Rule 2.07); a certificate of exemption follows.",
    ["recognized or accredited schools, their foundations, and libraries", "groups soliciting only their members", "appeals for a named person, with unpaid fundraisers", "charities funded by a community chest, with other gifts up to $25,000", "chartered volunteer fire departments and rescue units", "bona fide religious institutions (outside the definition, on conditions)"],
    "Read in the Secretary of State’s copy of the act (effective July 1, 2024) and the September 2025 rules (https://www.sos.ms.gov/sites/default/files/charities/MS%20Charities%20Act%20Rules%20-%20September%202025.pdf). Every exemption needs the notice."
  ),
  th(
    "NC",
    "N.C.G.S. § 131F-3(3); Secretary of State, Exemptions",
    "https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_131F/GS_131F-3.html",
    { amount: "50000", under: "less-than", words: "receives less than fifty thousand dollars ($50,000) in contributions", measure: "contributions", scope: "unstated", period: "in any calendar year", conditions: "No officer, trustee, organizer, fundraiser, or solicitor is paid." },
    "Exempt while contributions stay under $50,000 in the calendar year and no one is paid.",
    "A written request for exemption with proof (the Secretary of State issues a letter and reviews it yearly); no fee is listed.",
    ["solicitations for a religious institution", "government bodies", "accredited schools, public schools, and their foundations", "licensed hospitals and their foundations", "noncommercial radio and television stations", "volunteer fire departments, rescue squads, and EMS", "YMCAs and YWCAs", "licensed continuing care facilities"],
    "The Secretary of State’s fee page counts the immediately preceding fiscal year instead of any calendar year; the page follows the statute and its exemptions page (https://sosnc.gov/divisions/charities/exemptions)."
  ),
  noThreshold(
    "ND",
    "N.D.C.C. § 50-22-01(2)(b); § 50-22-02(1)",
    "https://ndlegis.gov/cencode/t50c22.pdf",
    "No money threshold; some organizations are left out of the definition of a charitable organization.",
    "None stated.",
    ["solicitations for a college or university", "volunteer-only solicitations for a government or community project", "elementary and secondary schools", "appeals for a named person, all gifts passed on", "religious organizations exempt from the federal annual return", "candidates, parties, and political committees"],
    "The Secretary of State’s page (https://sos.nd.gov/business/nonprofit-services/charitable-organizations.html) was read too."
  ),
  noThreshold(
    "NH",
    "RSA 7:19, I; N.H. Admin. R. Jus 402.01 and 402.02",
    "https://gc.nh.gov/rules/state_agencies/jus400.html",
    "No money threshold for registering a charitable trust.",
    "None stated; an organization may ask for a determination before registering (Form NHCT-10).",
    ["government bodies", "religious organizations and their auxiliaries", "trusts whose charitable interests are revocable or paid out within a year (on conditions)", "probate estates with a charitable bequest", "donated conservation easements"],
    "The rules’ $10,000 figure (less than $10,000 in investments and revenue) lets a registered charity suspend its annual reports; it is not an exemption from registering."
  ),
  th(
    "NJ",
    "N.J.S.A. 45:17A-26",
    "https://dca.njoag.gov/Statutes/Charitable-Registration-and-Investigation-Act.pdf",
    { amount: "10000", under: "or-less", words: "do not receive gross contributions in excess of $10,000 during a fiscal year", measure: "gross contributions", scope: "unstated", period: "in the fiscal year", conditions: "The statute: all its work, fundraising included, is done by volunteers, members, or officers not paid to solicit. The Division’s page: it uses no professional fundraiser.", whenPassed: "The source has registration and a report due within 30 days after contributions pass $10,000." },
    "Exempt while gross contributions stay at or under $10,000 in the fiscal year.",
    "None needed; the Division’s page says such a charity may stay registered, and may ask to withdraw after three years at or under $10,000.",
    ["religious organizations and charities they control", "approved schools and registered libraries that file their yearly report with the state", "local units of a registered parent, volunteer-run, up to $25,000 a year (deemed registered)"],
    "Read in the Division of Consumer Affairs’ copy of the act (revised February 21, 2013). Its registration page (https://dca.njoag.gov/charities/charities-registration-information-portal/) gives the same $10,000."
  ),
  noThreshold(
    "NM",
    "NMSA 1978 ch. 57, art. 22; Department of Justice, Charities",
    "https://nmdoj.gov/get-help/charities/",
    "No money threshold on the Department of Justice’s page; a charity operating in New Mexico registers within 30 days of its creation.",
    "None stated.",
    ["religious organizations and the groups that support them", "educational institutions", "school auxiliaries such as parent-teacher groups and booster clubs"],
    "The statute’s exemption section was not read (its official publisher’s site refused the request), so this row rests on the department’s page."
  ),
  noThreshold(
    "NV",
    "NRS 82A.100(1); 82A.110; 82A.025",
    "https://www.leg.state.nv.us/NRS/NRS-082A.html",
    "No money threshold; the only number is a count: solicitations to fewer than 15 people a year.",
    "A declaration of exemption on the Secretary of State’s form, before soliciting and every year after.",
    ["solicitations to fewer than 15 people a year", "solicitations to relatives of officers and directors only", "appeals for a named person", "alumni associations soliciting only people tied to their school", "religious organizations (outside the definition)", "federal government units"],
    "The act reaches 501(c)(3) organizations only."
  ),
  th(
    "NY",
    "N.Y. Executive Law § 172-a(2)(d); 13 NYCRR 91.3(b)(2)",
    "https://www.nysenate.gov/legislation/laws/EXC/172-A",
    { amount: "25000", under: "less-than", words: "gross contributions of less than twenty-five thousand dollars [$25,000] during a fiscal year", measure: "gross contributions", scope: "in-state", period: "in the fiscal year", conditions: "None of its fundraising is done by professional fundraisers or fundraising counsel.", whenPassed: "The source has registration with the Attorney General due within 30 days after contributions pass $25,000." },
    "Exempt from solicitation registration while gross contributions from New York stay under $25,000 in the fiscal year, with no professional fundraiser.",
    "None unless the Attorney General sends a notice; an organization may claim the exemption in the registration form’s exemption section.",
    ["religious organizations and charities they control", "schools soliciting only students, alumni, faculty, and families", "groups soliciting only members", "appeals for a named person", "local veterans, volunteer fire, and volunteer ambulance units", "schools, museums, and libraries reporting to the Regents", "parent-teacher associations"],
    "The statute names no place; the Attorney General’s rule (https://ag.ny.gov/sites/default/files/regulatory-documents/Regs-F.pdf) counts contributions from New York State, which the page follows. This is the Article 7-A exemption only; registering as a property holder under EPTL 8-1.4 has no money threshold."
  ),
  notCompared(
    "OH",
    "Ohio Rev. Code § 1716.03(G)",
    "https://codes.ohio.gov/ohio-revised-code/section-1716.03",
    "Exempt while gross revenue, less grants from governments and 501(c)(3) charities, stays at or under $25,000 in the preceding fiscal year, with no one paid mainly to solicit.",
    "None stated for the exemption.",
    ["religious organizations and charities they control", "501(c)(3) charities in Ohio two years or more, registered and reporting as charitable trusts", "schools soliciting only alumni, faculty, students, and families", "organizations soliciting only members, employees, or trustees", "public schools and their booster clubs"],
    "Not compared: Ohio counts gross revenue less certain grants, not contributions. The exemption does not lift the charitable trust registration and reports under §§ 109.23 to 109.31."
  ),
  noThreshold(
    "OK",
    "18 O.S. § 552.4",
    "https://www.oscn.net/applications/oscn/DeliverDocument.asp?CiteID=66920",
    "No money threshold; the $10,000 in § 552.3 sets only the lower fee.",
    "None stated; the Secretary of State says the organization judges for itself whether it fits an exemption.",
    ["religious organizations and those they control", "degree-granting schools soliciting mainly students and families", "fraternal, patriotic, and civic groups soliciting only members", "appeals for a named person, banked locally with no deductions"],
    "Registration is with the Secretary of State. The Attorney General’s page (https://oklahoma.gov/oag/about/divisions/charity-enforcement.html) was read too."
  ),
  noThreshold(
    "OR",
    "ORS 128.640; 128.660",
    "https://www.oregonlegislature.gov/bills_laws/ors/ors128.html",
    "No money threshold; registration turns on holding assets, soliciting, or doing business in Oregon.",
    "None stated.",
    ["government bodies", "religious organizations holding property for religious purposes", "registered and historic cemeteries", "remainder trusts whose only beneficiary is the trustee"],
    "The Department of Justice’s page (https://www.doj.state.or.us/charitable-activities/starting-or-closing-a-charity/registering-a-new-charity/) adds mutual benefit nonprofits without charitable purposes and schools that hold no Oregon property and solicit only alumni."
  ),
  th(
    "PA",
    "10 P.S. § 162.6(a)(8); Department of State, Excluded or exempt organizations",
    "https://www.palegis.us/statutes/unconsolidated/law-information/view-statute?txtType=PDF&SessYr=1990&ActNum=0202.&SessInd=0",
    { amount: "25000", under: "or-less", words: "receives contributions of $25,000 or less annually", measure: "contributions (the Department: gross national contributions)", scope: "all", period: "in the year", conditions: "No one who solicits is paid.", whenPassed: "The source has the registration statement due within 30 days after contributions pass $25,000." },
    "Exempt while contributions stay at or under $25,000 a year and no solicitor is paid.",
    "None stated for this exemption.",
    ["public-safety personnel groups for active members (outside the definition)", "bona fide religious institutions (outside the definition)", "accredited schools and their foundations", "regulated hospitals and their foundations", "volunteer-run veterans units, fire companies, and rescue squads", "public libraries reporting to the State Library", "recognized parent-teacher associations"],
    "The act names no place; the Department of State’s page (https://www.pa.gov/agencies/dos/programs/charities/excluded-or-exempt-organizations) says gross national contributions, which the page follows. The act’s section 7 also has a volunteer-run charity at $25,000 or less a fiscal year file a short form; the exemption does not lift the act’s other duties."
  ),
  th(
    "RI",
    "R.I. Gen. Laws § 5-53.1-3",
    "https://webserver.rilegislature.gov/Statutes/TITLE5/5-53.1/5-53.1-3.htm",
    { amount: "25000", under: "or-less", words: "in excess of twenty-five thousand dollars ($25,000)", measure: "gross contributions, not counting gifts from companies, foundations, governments, or registered federated funds", scope: "unstated", period: "in the fiscal year", conditions: "No professional fundraiser, and no officer, director, member, or trustee gets its assets or income.", whenPassed: "The source has registration due within 30 days after contributions pass $25,000." },
    "Exempt while gross contributions (less gifts from companies, foundations, and governments) stay at or under $25,000 in the fiscal year.",
    "No registration statement; the information the director asks for to back the exemption.",
    ["accredited schools and parent-teacher groups", "appeals for a named person", "groups soliciting only members", "solicitations of companies, foundations, or governments only", "nonprofit hospitals", "veterans organizations", "public libraries and historical societies", "churches and religious organizations", "volunteer fire and rescue associations", "land trusts", "food banks and pantries"],
    "Gifts from companies, foundations, and governments are left out of the count, so the figure Rhode Island counts can be smaller than total contributions: entered as Rhode Island’s own count, it is compared as it stands."
  ),
  notCompared(
    "SC",
    "S.C. Code § 33-56-50(A)(3), (B), (C)",
    "https://www.scstatehouse.gov/code/t33c056.php",
    "Exempt while gross revenue stays at or under $25,000 in the fiscal year, on conditions; or at or under $10,000 whatever the fundraising.",
    "A yearly exemption filing on the Secretary of State’s form, with no fee.",
    ["public school districts and schools", "schools soliciting only students, families, alumni, and faculty", "appeals for a named person", "groups soliciting only members", "congressionally chartered veterans organizations", "government bodies", "parent-teacher groups and local chambers of commerce (outside the act)"],
    "Not compared: South Carolina counts gross revenue, not contributions. The $25,000 test also needs an IRS exemption letter, no one paid over $500 a year, and no professional solicitor; it replaced a $20,000 calendar-year test in 2026 (Act No. 170)."
  ),
  th(
    "TN",
    "Tenn. Code § 48-101-502(a)(2); Secretary of State, Charitable Organization Exemption Request Guide",
    "https://sos.tn.gov/charities/guides/charitable-organization-exemption-request-guide",
    { amount: "50000", under: "or-less", words: "gross contributions from the public in excess of $50,000 during a fiscal year", measure: "gross contributions from the public", scope: "unstated", period: "in the fiscal year", conditions: "It does not intend to receive more." },
    "Exempt while gross contributions from the public stay at or under $50,000 in the fiscal year.",
    "A yearly exemption request on the same online application as a renewal, due six months after the fiscal year ends; no fee.",
    ["bona fide religious institutions", "schools and their supporting organizations", "volunteer fire departments and rescue squads", "political parties, candidates, and committees", "hospitals and nursing homes"],
    "Read on the Secretary of State’s pages (with https://sos.tn.gov/charities/faqs); the statute was not read."
  ),
  th(
    "VA",
    "Va. Code § 57-60(A)(3), (C)",
    "https://law.lis.virginia.gov/vacode/title57/chapter5/section57-60/",
    { amount: "5000", under: "or-less", words: "in excess of $5,000", measure: "contributions from the public", scope: "unstated", period: "in the calendar year, and in each of the three calendar years before it", conditions: "All its work, fundraising included, is unpaid, and no officer or member gets its assets or income; the three years before must be at or under $5,000 too.", whenPassed: "The source has registration and a report due within 30 days after contributions pass $5,000." },
    "Exempt, on application, while contributions stay at or under $5,000 this calendar year and in each of the three before, all work unpaid.",
    "An exemption application to the Commissioner (Form 100, with a budget and three years of treasurer’s reports) and a $10 fee.",
    ["churches (outside the definition)", "accredited schools and their foundations", "appeals for a named person", "groups soliciting only members", "health care institutions and their supporting organizations", "civic organizations", "labor unions and trade associations", "501(c)(3)s soliciting only by grant proposals", "the American Red Cross and its chapters"],
    "The exemption is claimed by applying; it is not automatic. The form (https://www.vdacs.virginia.gov/pdf/oca100exemption.pdf) was read too. The page compares this year only."
  ),
  th(
    "WA",
    "RCW 19.09.081; RCW 19.09.020",
    "https://app.leg.wa.gov/rcw/default.aspx?cite=19.09.081",
    { amount: "50000", under: "less-than", words: "less than fifty thousand dollars [$50,000] in any accounting year", measure: "the amount raised from the public", scope: "unstated", period: "in any accounting year", conditions: "All its work, fundraising included, is unpaid, and no officer, director, member, or trustee gets its assets or income." },
    "Exempt from the registration application while it raises under $50,000 in the accounting year, all work unpaid.",
    "None; the Secretary of State encourages optional registration.",
    ["churches and their auxiliaries (outside the definition)", "political organizations (outside the definition)", "appeals for a named person"],
    "The Secretary of State’s questions page (https://www.sos.wa.gov/corporations-charities/frequently-asked-questions-faqs/charitable-organizations-frequently-asked-questions) gives the same figure."
  ),
  th(
    "WI",
    "Wis. Stat. § 202.12(5)(a)3. and (8)",
    "https://docs.legis.wisconsin.gov/statutes/statutes/202/ii/12/5",
    { amount: "25000", under: "or-less", words: "does not intend to raise or receive contributions in excess of $25,000", measure: "contributions", scope: "unstated", period: "in the fiscal year", conditions: "All its work, solicitation included, is unpaid, and no officer or member gets its assets or income.", whenPassed: "The source has registration due within 30 days after contributions pass $25,000." },
    "Exempt while contributions stay at or under $25,000 in the fiscal year, all work unpaid.",
    "None stated.",
    ["organizations exempt from the federal annual return, such as churches", "candidates, parties, and committees", "groups soliciting only members", "veterans organizations", "accredited colleges and their foundations", "appeals for a named person", "government bodies", "private schools"],
    "The department may raise the figure for inflation and post it; its questions page (https://dfi.wi.gov/Pages/BusinessServices/CharitableProfessionalOrganizations/CharitableOrganizationsFAQ.aspx) showed no change."
  ),
  th(
    "WV",
    "W. Va. Code § 29-19-6",
    "https://code.wvlegislature.gov/29-19-6/",
    { amount: "50000", under: "or-less", words: "in excess of $50,000 during a calendar year", measure: "contributions, donations, or grants from the public", scope: "unstated", countsMore: true, period: "in the calendar year", conditions: "It uses no professional solicitor or fundraiser.", whenPassed: "The source has the registration statement due within 30 days after contributions pass $50,000." },
    "Exempt while contributions, donations, and grants stay at or under $50,000 in the calendar year, with no professional solicitor.",
    "A letter to the Secretary of State describing the organization, its fundraising, and its expected yearly revenue; no fee is stated.",
    ["accredited schools and their support groups", "appeals for a named person", "nonprofit hospitals and licensed nursing homes", "groups soliciting only members", "churches and religious bodies", "sponsors of a single event for a registered charity"],
    "The code page shows two 2020 versions of the section; both carry $50,000. The count takes in grants, so a total of contributions alone does not settle it. The Secretary of State’s questions page (https://sos.wv.gov/charities-frequently-asked-questions) was read too."
  ),
  noRegistration("AZ", "Laws 2013, ch. 234, § 4 (repealing A.R.S. §§ 44-6552 to 44-6560)", "https://www.azleg.gov/legtext/51leg/1r/laws/0234.htm", "The registration sections were repealed in 2013."),
  noRegistration("DE", "Division of Revenue, Fundraisers and Charitable Solicitations", "https://revenue.delaware.gov/business-tax-forms/fundraisers-and-charitable-solicitations/", "The division’s page says no state statute requires charitable solicitations to be registered."),
  noRegistration("IA", "Iowa Code § 13C.2", "https://www.legis.iowa.gov/docs/code/2026/13C.html", "Registers professional commercial fund-raisers only."),
  noRegistration("ID", "Idaho Code §§ 48-1201 to 48-1206 (Idaho Charitable Solicitation Act)", "https://legislature.idaho.gov/statutesrules/idstat/title48/t48ch12/", "None of the act’s sections is a registration."),
  noRegistration("IN", "Attorney General, Charitable Fundraising", "https://www.in.gov/attorneygeneral/consumer-protection-division/charities-and-donors/charitable-fundraising/", "Professional fundraisers, consultants, and solicitors register; charities soliciting through their own people do not."),
  noRegistration("NE", "Secretary of State, Information: Charitable Solicitors", "https://sos.nebraska.gov/licensing/information-charitable-solicitors", "The page says the law that registered charitable solicitors was repealed."),
  noRegistration("SD", "SDCL ch. 37-30", "https://sdlegislature.gov/api/Statutes/37-30.html?all=true", "Registers paid solicitors; no section registers the charity itself."),
  noRegistration("TX", "Attorney General, Charitable Trusts, Registration and Filings", "https://www.texasattorneygeneral.gov/divisions/charitable-trusts/registration-and-filings", "Most charities do not register; certain law enforcement, public safety, and veterans organizations do, and their exemptions were not read."),
  noRegistration("VT", "9 V.S.A. § 2473", "https://legislature.vermont.gov/statutes/section/09/063/02473", "A paid fundraiser files a notice; no section has the charity register."),
  noRegistration("WY", "Secretary of State, Business FAQs", "https://sos.wyo.gov/faqs.aspx?root=BUS", "The page says Wyoming has no state requirements for charities and fund raisers."),
  { code: "UT", citation: "Utah Code §§ 13-22-104 and 13-22-110 (effective May 6, 2026)", sourceUrl: "https://le.utah.gov/xcode/Title13/Chapter22/C13-22-S110_2026050620260506.html", checkedOn: "2026-11-30", status: "none", threshold: null, summary: "No charity registration in the source read, so no exemption to claim.", exemptFiling: "", classes: [], notes: "Read for the fees table on November 30, 2026: registration is for professional fundraisers and consultants; a nonprofit corporation files its latest federal annual return each year." }
];
var NOT_READ = {
  MT: "Not read: no Montana charity registration statute was found on December 3, 2026, and no official page that opened says in words that charities do not register (the Department of Justice’s charity pages name no registration; the one page that said so no longer opens)."
};
var NP_REGISTRATION_EXEMPTIONS = {
  id: "charity-registration-exemptions",
  label: "state charity registration exemptions",
  checkedOn: CHECKED,
  members: REF_US_STATES_DC,
  rows: ROWS,
  notCovered: REF_US_STATES_DC.filter((m) => !ROWS.some((r) => r.code === m.code)).map((m) => ({ code: m.code, kind: "not-read", reason: NOT_READ[m.code] ?? "Not yet read from an official source for this table." })),
  // oscn.net is the Oklahoma State Courts Network, the Oklahoma Supreme Court's own site, which publishes the statutes.
  officialHosts: ["oscn.net"]
};
var isCents = (n) => Number.isSafeInteger(n) && n >= 0;
function amountSpellings(cents) {
  const whole = formatUSD(cents).replace(/\.00$/, "");
  return [whole, whole.replace("$", ""), formatUSD(cents)];
}
function npExWordsKeepAmountUnder(words) {
  const w = words.toLowerCase();
  if (w.includes("less than")) return false;
  if (/in excess of|more than|or less|not exceed/.test(w)) return true;
  return null;
}
function npExThresholdProblem(t) {
  if (!t || typeof t !== "object") return "no threshold";
  if (!isCents(t.amount) || t.amount === 0) return "the amount is not whole cents above $0";
  if (typeof t.atAmountUnder !== "boolean") return "whether the amount itself is under is not set";
  if (typeof t.words !== "string" || !amountSpellings(t.amount).some((s) => t.words.includes(s))) return `the boundary words do not hold the amount ${formatUSD(t.amount)}`;
  const keeps = npExWordsKeepAmountUnder(t.words);
  if (keeps === null) return 'the boundary words say neither "less than" nor "in excess of", "more than", "or less", or "not exceed"';
  if (keeps !== t.atAmountUnder) return `the boundary words put the amount itself ${keeps ? "under" : "over"}, but the row says otherwise`;
  if (!(t.scope in NP_EX_SCOPE_WORDS)) return "unknown scope";
  if (typeof t.countsMore !== "boolean") return "whether the state counts more than contributions is not set";
  if (typeof t.measure !== "string" || t.measure.trim().length < 5) return "what is counted is not named";
  if (typeof t.period !== "string" || t.period.trim().length < 5) return "the period is not named";
  if (typeof t.conditions !== "string" || typeof t.whenPassed !== "string") return "conditions not in words";
  return "";
}
function checkNpExemptionTable(table = NP_REGISTRATION_EXEMPTIONS) {
  const checks = new CheckList();
  checks.addAll(refCheckTable(table));
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const bad = [];
  const badText = [];
  for (const r of rows) {
    if (r.status === "threshold") {
      const q = npExThresholdProblem(r.threshold);
      if (q) bad.push(`${r.code} (${q})`);
    } else if (["no-threshold", "not-compared", "none"].includes(r.status)) {
      if (r.threshold !== null) bad.push(`${r.code} (holds a threshold but is marked ${r.status})`);
    } else bad.push(`${r.code} (unknown status)`);
    if (typeof r.summary !== "string" || r.summary.trim().length < 20) badText.push(`${r.code} (summary)`);
    if (typeof r.notes !== "string" || typeof r.exemptFiling !== "string") badText.push(`${r.code} (notes)`);
    if (!Array.isArray(r.classes) || r.classes.some((c) => typeof c !== "string" || c.trim().length < 4)) badText.push(`${r.code} (exempt classes)`);
    if (r.status === "not-compared" && r.notes.trim().length < 20) badText.push(`${r.code} (the reason it is not compared)`);
    if (r.status === "none" && (r.classes.length > 0 || r.exemptFiling !== "")) badText.push(`${r.code} (no registration, but lists exemptions)`);
  }
  checks.that("np-ex-thresholds", "Every threshold is whole cents, its boundary words hold its amount and agree with whether the amount itself is under, and it names what is counted, from where, and for which period; only a row with a threshold holds one", bad.length === 0, bad.join("; "));
  checks.that("np-ex-text", "Every row states its threshold in words, lists its exempt classes, and a row not compared says why", badText.length === 0, badText.join("; "));
  return checks.all;
}
var isUnderA = (x, t) => t.atAmountUnder ? x <= t.amount : x < t.amount;
var isUnderB = (x, t) => {
  const m = t.amount - x;
  return m > 0 || m === 0 && t.atAmountUnder;
};
var NP_EX_OWN_WORDS = "this state’s own count, as entered";
var NP_EX_TOTAL_WORDS = "contributions from all sources";
var NP_EX_PART_WORDS = "contributions from all sources, so any part of them too";
function sideOf(row, figures, under) {
  const t = row.threshold;
  const own = figures.byState[row.code];
  const total = figures.total;
  if (own !== void 0) return { side: under(own, t) ? "under" : "over", figure: own, figureWords: NP_EX_OWN_WORDS };
  if (total !== null && !t.countsMore) {
    if (t.scope === "all") return { side: under(total, t) ? "under" : "over", figure: total, figureWords: NP_EX_TOTAL_WORDS };
    if (under(total, t)) return { side: "under", figure: total, figureWords: NP_EX_PART_WORDS };
  }
  return { side: "unknown", figure: null, figureWords: "" };
}
function npExNeedsWords(row) {
  const t = row.threshold;
  if (!t) return "";
  if (t.countsMore) return "Needs this state’s own count: it counts more than contributions.";
  if (t.scope === "all") return "Needs contributions from all sources, or this state’s own count.";
  return "Needs this state’s own count, or a total at or under the threshold.";
}
function npExFigure(raw, label) {
  const t = raw.trim();
  if (t === "") return null;
  let cents;
  try {
    cents = parseAmount(t);
  } catch {
    throw new Error(`${label}: enter an amount such as 40000 or 40,000.00, or leave it empty.`);
  }
  if (cents < 0) throw new Error(`${label}: enter an amount of zero or more.`);
  return cents;
}
function npExStateFigures(raw, members = REF_US_STATES_DC) {
  const out = {};
  const text = raw.trim();
  if (text === "") return out;
  const pieces = text.split(/[;\n]+|,(?=\s*[A-Za-z]{2}(?![A-Za-z]))/).map((p) => p.trim()).filter(Boolean);
  for (const piece of pieces) {
    const m = /^([A-Za-z]{2})(?![A-Za-z])\s*[:=]?\s*(.*)$/.exec(piece);
    if (!m) throw new Error(`"${piece}": write a two-letter state code and an amount, such as NY 9,000.`);
    const code = m[1].toUpperCase();
    if (!members.some((s) => s.code === code)) throw new Error(`${code} is not a state code. Use two-letter codes such as NY, NJ.`);
    if (code in out) throw new Error(`${code} is entered twice.`);
    const amount = m[2].trim();
    if (amount === "") throw new Error(`"${piece}": write a two-letter state code and an amount, such as NY 9,000.`);
    if (!/^\$?\s*\d{1,3}(,\d{3})*(\.\d{1,2})?$|^\$?\s*\d+(\.\d{1,2})?$/.test(amount)) throw new Error(`${code}: enter an amount of zero or more, such as 9,000 or 9000.00.`);
    out[code] = parseAmount(amount.replace(/^\$\s*/, ""));
  }
  return out;
}
function npRegistrationExemptions(figures, picked = [], table = NP_REGISTRATION_EXEMPTIONS) {
  const name = (code) => refMemberName(table.members, code);
  const codes = new Set(picked.map((c) => c.trim().toUpperCase()).filter(Boolean));
  const unknown = [...codes].filter((c) => !table.members.some((m) => m.code === c));
  if (unknown.length) throw new Error(`Not a state code: ${unknown.join(", ")}. Use two-letter codes such as CA, NY, DC.`);
  const wanted = (code) => codes.size === 0 || codes.has(code);
  const rows = table.rows.filter((r) => wanted(r.code)).sort((a, b) => name(a.code).localeCompare(name(b.code)));
  const compared = rows.filter((r) => r.status === "threshold").map((row) => {
    const s = sideOf(row, figures, isUnderA);
    return { row, name: name(row.code), ...s, margin: s.figure === null ? null : row.threshold.amount - s.figure };
  });
  const result = {
    figures,
    picked: table.members.filter((m) => wanted(m.code)).map((m) => m.code),
    compared,
    other: rows.filter((r) => r.status !== "threshold"),
    notRead: table.notCovered.filter((g) => wanted(g.code))
  };
  return { ...result, checks: verifyNpRegistrationExemptions(result, table) };
}
function verifyNpRegistrationExemptions(r, table = NP_REGISTRATION_EXEMPTIONS) {
  const checks = new CheckList();
  checks.addAll(checkNpExemptionTable(table));
  const byCode = new Map(table.rows.map((row) => [row.code, row]));
  const wrong = [];
  const margins = [];
  for (const e of r.compared) {
    const row = byCode.get(e.row.code);
    if (!row || row.status !== "threshold" || !row.threshold || e.row !== row) {
      wrong.push(`${e.row.code} (not the table's threshold row)`);
      continue;
    }
    const again = sideOf(row, r.figures, isUnderB);
    if (again.side !== e.side || again.figure !== e.figure) wrong.push(`${row.code} (${e.side} first way, ${again.side} second way)`);
    if (e.figure !== null) {
      const entered = [r.figures.total, r.figures.byState[row.code]].filter((x) => x !== null && x !== void 0);
      if (!entered.includes(e.figure)) wrong.push(`${row.code} (compared ${e.figure}, which is not a figure entered)`);
      if (e.margin === null || e.margin + e.figure !== row.threshold.amount) margins.push(`${row.code} (${e.margin})`);
    } else if (e.margin !== null) margins.push(`${row.code} (a margin with no figure)`);
  }
  checks.that("np-ex-side", "Every state’s side of its threshold, read again by the sign of the difference, is the same, and was read on a figure entered", wrong.length === 0, wrong.join("; "));
  checks.that("np-ex-margin", "Every difference from a threshold, added back to the figure, gives the threshold", margins.length === 0, margins.join("; "));
  const misplaced = [];
  for (const o of r.other) if (byCode.get(o.code) !== o || o.status === "threshold") misplaced.push(`${o.code} (listed with no threshold, but the table's row differs or has one)`);
  for (const g of r.notRead) if (!table.notCovered.some((n) => n.code === g.code && n.reason === g.reason)) misplaced.push(`${g.code} (listed as not read, but the table reads it)`);
  const seen = /* @__PURE__ */ new Map();
  for (const code of [...r.compared.map((e) => e.row.code), ...r.other.map((o) => o.code), ...r.notRead.map((g) => g.code)]) seen.set(code, (seen.get(code) ?? 0) + 1);
  const off = r.picked.filter((c) => seen.get(c) !== 1);
  const extra = [...seen.keys()].filter((c) => !r.picked.includes(c));
  checks.that(
    "np-ex-every-state",
    "Every state picked is listed once, as the table has it: with its threshold, with none to compare and why, or as not read",
    off.length + extra.length + misplaced.length === 0,
    [off.length ? `listed other than once: ${off.join(", ")}` : "", extra.length ? `not picked: ${extra.join(", ")}` : "", ...misplaced].filter(Boolean).join("; ")
  );
  const unreadCompared = r.compared.filter((e) => table.notCovered.some((g) => g.code === e.row.code)).map((e) => e.row.code);
  checks.that("np-ex-unread", "No state that was not read is given a threshold", unreadCompared.length === 0, unreadCompared.join(", "));
  const above = [];
  if (r.figures.total !== null) {
    for (const [code, cents] of Object.entries(r.figures.byState)) {
      const t = byCode.get(code)?.threshold;
      if (cents > r.figures.total && !t?.countsMore) above.push(`${code} (${formatUSD(cents)} against ${formatUSD(r.figures.total)})`);
    }
  }
  checks.that("np-ex-own-within-total", "No state’s own count is more than the contributions from all sources, where the state counts only contributions", above.length === 0, `A state’s own count is more than the total from all sources: ${above.join("; ")}`);
  const unknown = r.compared.filter((e) => e.side === "unknown").map((e) => e.row.code);
  checks.that("np-ex-figures", "Every threshold is compared with a figure", unknown.length === 0, `Not compared (the figure the state counts was not entered, or the figures entered do not settle it): ${unknown.join(", ")}`, "warning");
  return checks.all;
}
function npThresholdWords(t) {
  return `“${t.words}”: ${t.measure}, ${NP_EX_SCOPE_WORDS[t.scope]}, ${t.period}`;
}
var NP_EX_STATUS_WORDS = {
  threshold: "Threshold",
  "no-threshold": "No money threshold",
  "not-compared": "Read, not compared",
  none: "No registration"
};
var NP_EX_SIDE_WORDS = {
  under: "Under the threshold",
  over: "Over the threshold",
  unknown: "Not compared"
};
function npMarginWords(e) {
  if (e.margin === null) return "";
  if (e.margin === 0) return "At the threshold";
  return e.margin > 0 ? `${formatUSD(e.margin)} under` : `${formatUSD(-e.margin)} over`;
}
var NP_EX_CSV_HEADERS = [
  "State",
  "Code",
  "Status",
  "Result",
  "Threshold",
  "Figure compared",
  "Under the threshold by (negative: over by)",
  "Threshold (source words)",
  "Counted (our words)",
  "Other conditions (our words)",
  "Once passed (our words)",
  "Summary (our words)",
  "Exemption filing",
  "Other exempt classes",
  "Notes",
  "Citation",
  "Source",
  "Read on"
];
function npExCsvRows(r) {
  const tail = (row) => [row.summary, row.exemptFiling, row.classes.join("; "), row.notes, row.citation, row.sourceUrl, row.checkedOn];
  const compared = r.compared.map((e) => {
    const t = e.row.threshold;
    return [
      e.name,
      e.row.code,
      NP_EX_STATUS_WORDS.threshold,
      NP_EX_SIDE_WORDS[e.side],
      toDecimal(t.amount),
      e.figure === null ? "" : toDecimal(e.figure),
      e.margin === null ? "" : toDecimal(e.margin),
      t.words,
      `${t.measure}, ${NP_EX_SCOPE_WORDS[t.scope]}, ${t.period}`,
      t.conditions,
      t.whenPassed,
      ...tail(e.row)
    ];
  });
  const other = r.other.map((row) => [refMemberName(REF_US_STATES_DC, row.code), row.code, NP_EX_STATUS_WORDS[row.status], "", "", "", "", "", "", "", "", ...tail(row)]);
  const unread = r.notRead.map((g) => [refMemberName(REF_US_STATES_DC, g.code), g.code, "Not read", "", "", "", "", "", "", "", "", g.reason, "", "", "", "", "", ""]);
  return [[...NP_EX_CSV_HEADERS], ...compared, ...other, ...unread];
}

export {
  NP_EX_SCOPE_WORDS,
  NP_REGISTRATION_EXEMPTIONS,
  npExWordsKeepAmountUnder,
  npExThresholdProblem,
  checkNpExemptionTable,
  NP_EX_OWN_WORDS,
  NP_EX_TOTAL_WORDS,
  NP_EX_PART_WORDS,
  npExNeedsWords,
  npExFigure,
  npExStateFigures,
  npRegistrationExemptions,
  verifyNpRegistrationExemptions,
  npThresholdWords,
  NP_EX_STATUS_WORDS,
  NP_EX_SIDE_WORDS,
  npMarginWords,
  NP_EX_CSV_HEADERS,
  npExCsvRows
};
