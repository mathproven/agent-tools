// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  REF_US_STATES_DC,
  refCheckTable,
  refCount,
  refMemberName,
  refNameList,
  refTally
} from "./sourced.mjs";
import {
  CheckList
} from "./money.mjs";

// packages/core/src/insurance/surplusLinesDiligentSearch.ts
var CHECKED = "2026-12-11";
function row(code, citation, sourceUrl, rule, declinations, varies, whoDeclines, ruleText, exportList, exportText, exemptText, recordText, notes) {
  return { code, citation, sourceUrl, checkedOn: CHECKED, rule, declinations, varies, whoDeclines, ruleText, exportList, exportText, exemptText, recordText, notes };
}
var ROWS = [
  // ROWS-START
  row("AK", "AS 21.34.020; 3 AAC 25.010(a); 3 AAC 25.035, as set out on Division of Insurance form 08-1236 and Bulletin B 15-10", "https://www.Commerce.Alaska.gov/web/portals/11/pub/SurplusLines/08-1236.pdf", "search-no-count", null, false, "admitted insurers actually writing that kind or class of insurance in Alaska", "Before placing through a surplus lines broker, the producing broker must carry out and document a diligent " +
    "search among admitted insurers that actually write the kind or class of insurance the client needs. " +
    "The materials read name no number of declinations; documentation may be declinations, proof the full " +
    "amount could not be had, the placement list, or a director's exception.", "yes", "The director keeps a surplus lines placement list (3 AAC 25.040); affirming that the coverage is on " +
    "the current list is an accepted form of documentation in place of declinations. The class, line and " +
    "list code must be identified.", "An exception from the director under AS 21.34.020(a)(4). An exempt commercial purchaser that was told " +
    "admitted cover may give more protection and then asked in writing for a nonadmitted placement.", "Producing broker and surplus lines broker keep the documentation in the insured's file (3 AAC 25.035). " +
    "The producing broker gives it to the surplus lines broker within 15 days after binding. Oral declinations " +
    "must be written up with insurer name, location, phone, person contacted, date and reason. A declination " +
    "may be reused for other insureds for up to 180 days. The division's Affidavit of Due Diligence (08-1236) " +
    "is optional.", "AS 21.34.020 and 3 AAC 25.010 were not opened directly (akleg.gov returned 403); their content was read " +
    "as quoted and summarized on the division's own form 08-1236 (rev. 4/24/17, which reprints 3 AAC 25.035) " +
    "and Bulletin B 15-10 (October 2015). The form has two declination slots but no stated minimum. If the " +
    "regulation itself names a number, it was not seen."),
  row("AL", "Ala. Code § 27-10-20(1)(b), as explained in the Alabama Department of Insurance Surplus Line Broker FAQs; ALDOI Bulletin 2010-01", "https://aldoi.gov/SurplusLineWeb/PDF/SLBrokerFAQs.pdf", "count", 3, true, "authorized (admitted) insurers", "The department's broker FAQ says three declinations meet the diligent effort requirement before placing " +
    "in the non-admitted market, and the effort is needed each time a policy is written. Bulletin 2010-01 " +
    "says wind and hail property cover south of I-10 in Baldwin and Mobile counties needs no declinations.", "no", "", "Wind/hail property cover for property in Baldwin or Mobile County south of Interstate 10 needs no contact " +
    "with or declinations from authorized insurers (Bulletin 2010-01). From July 1, 2024, Act 2024-71 lets " +
    "a transaction made under 15 U.S.C. 8205 (exempt commercial purchaser) be exempt from the diligent effort " +
    "requirement.", "The diligent efforts must be shown in a required field of the broker's quarterly ID-12 report filed " +
    "with the department. Under Bulletin 2010-01 the producer or broker must be able to document that the " +
    "wind/hail criteria are met; a surplus line broker may rely on the referring producer's certification.", "The figure is the department's FAQ reading of § 27-10-20(1)(b); the statute text on the legislature's " +
    "site (JavaScript app) was not opened. Act 2024-71 was read only as summarized in the FAQ. Bulletin 2010-01 " +
    "(March 18, 2010) calls itself temporary until replaced by regulation; the FAQ still cites it. No export " +
    "list found in what was read."),
  row("AR", "Ark. Code Ann. § 23-65-305 as applied by Arkansas Insurance Department Rule 24, Section 5", "https://portal.insurance.arkansas.gov/LegalPubsPublic/Documents/Rules/rule_24.pdf", "search-no-count", null, false, "admitted insurers the originating producer believes are actually marketing that kind or class in Arkansas", "The originating producer must first try admitted insurers it believes market that kind or class in the " +
    "state. No number of declinations is named. An admitted offer priced 20% or more above the surplus line " +
    "cost may count as a declination. Only the balance not writable by admitted insurers may be exported.", "not-stated", "", "", "Surplus line broker's affidavit, Form SL-2, filed with the Commissioner within 60 days after the end " +
    "of the month of placement (§ 23-65-306); the broker may rely on the originating producer's diligent " +
    "effort. Form SL-3 disclosure is signed by the insured and kept by the originating producer. The process " +
    "applies again at each renewal or rewrite.", "Rule 24 read is the version signed March 10, 2010; whether it has been amended since was not checked. " +
    "The statute § 23-65-305 itself was not opened (Arkansas code is hosted by a vendor), so any exempt commercial " +
    "purchaser clause or written-documentation duty in the current statute was not read."),
  row("AZ", "A.R.S. § 20-407(A)(2), (B); § 20-401(4); § 20-409", "https://www.azleg.gov/ars/20/00407.htm", "count", 3, false, "insurers authorized in Arizona to write that coverage or type, class or kind of insurance", "Unless the coverage is a recognized surplus line, it must be unavailable after diligent effort (or placed " +
    "only beyond what admitted insurers will write). Diligent effort is defined as having sought the same " +
    "risk from at least three insurers authorized to write that coverage. Placement may not be for a better " +
    "rate or terms.", "yes", "The director may, after a hearing, declare coverages not readily procurable from authorized insurers " +
    "to be recognized surplus lines (§ 20-409); a recognized surplus line is an alternative to the diligent " +
    "effort showing under § 20-407(A)(2).", "The unavailability condition does not apply to industrial insureds as defined in § 20-401.07 (§ 20-407(B)).", "Each industrial insured certifies its status on a director-prescribed form at inception, each renewal " +
    "and at least yearly; the broker keeps it on file. No diligent effort affidavit was named in the sections " +
    "read.", "The § 20-401(4) definition speaks of having 'sought' insurance from three authorized insurers rather " +
    "than of three declinations. Sections on broker reports or affidavits (e.g. § 20-408 onward) were not " +
    "read. No separate exempt commercial purchaser clause was seen in § 20-407."),
  row("CA", "Cal. Ins. Code § 1763(a), (b), (f)-(h); § 1763.1; CDI Bulletin 2024-10", "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=INS&sectionNum=1763.", "count", 3, true, "admitted insurers that actually write that type of coverage", "The surplus line broker must make sure a diligent search is made among admitted insurers actually writing " +
    "the type of insurance before placing it with a nonadmitted insurer, and not for a lower rate. A standardized " +
    "form showing that three such insurers declined, or that fewer than three write the type, is prima facie " +
    "evidence the search was made. The Commissioner may direct further searches for similar placements (§ " +
    "1763(b)).", "yes", "Under § 1763.1 the Commissioner, after a public hearing, may list coverages with no reasonable or adequate " +
    "admitted market (or new products); listed coverages are exempt from § 1763 except the confidential written " +
    "report. The list is reviewed yearly; the 2024 list was kept unchanged (Bulletin 2024-10).", "No diligent search for a commercial insured as defined in § 1760.1(b) once the broker has disclosed " +
    "in writing that admitted cover may or may not be available and the insured has then asked in writing " +
    "for the surplus placement (§ 1763(h)). Section 1763 also does not apply to Mexico-only cover from a " +
    "nonadmitted Mexican insurer (§ 1763(f)) or to extending an existing surplus lines policy, on the same " +
    "terms, for up to 90 days in any 12 months (§ 1763(g)).", "Within 60 days of placement the surplus line broker files a confidential written report on the placement " +
    "and the Commissioner's standardized form describing the efforts with admitted insurers and their results, " +
    "signed by the licensee who made or supervised the search (§ 1763(a)). Coverages on the export list still " +
    "need the confidential report (§ 1763.1).", "§ 1763 read on leginfo.legislature.ca.gov (opened in a browser; plain fetches get a 403 challenge). " +
    "The 2015 CDI homeowners notice states the three-declination rule as a requirement; the statute frames " +
    "it as prima facie evidence. Form detail published by the Surplus Line Association (slacal.com) is not " +
    "used, as that host is not a government site."),
  row("CT", "Conn. Gen. Stat. § 38a-741(b); Connecticut Insurance Department Bulletin SL-5 (October 4, 2023)", "https://portal.ct.gov/cid/-/media/CID/1_Bulletins/Bulletin-SL-05.pdf", "count", 3, false, "authorized (licensed) insurers that customarily write that type of insurance", "Licensee and insured must first make a diligent effort, as the commissioner defines it, to get the full " +
    "amount from authorized insurers; surplus lines may cover only the excess. The department presumes diligent " +
    "effort when the risk was declined by three authorized insurers that customarily write that type, or " +
    "the class is on its Exportable List.", "yes", "The department publishes an Exportable List of lines, sublines or classes generally unavailable from " +
    "admitted insurers or a residual market; a listed class is presumed to meet diligent effort.", "Diligent effort is not required for a policy that provides or includes flood insurance, including NFIP " +
    "flood (§ 38a-741(b)(2)(A)), or for an exempt commercial purchaser once the broker has disclosed that " +
    "admitted cover may be available and the purchaser has then asked in writing for the nonadmitted placement " +
    "(§ 38a-741(b)(2)(B)).", "Since Public Act 23-65 brokers no longer file signed diligent effort statements; they keep all documentation " +
    "and give it to the Commissioner on request. Declination records (reason, date, underwriter's name and " +
    "title) are kept for the policy period plus one year. The department places the search duty on the retail " +
    "agent.", "The 'three declinations' figure is the department's stated presumption in Bulletin SL-5, not a number " +
    "written in § 38a-741. Bulletin SL-3 (2012) guidelines remain in force but were not read. The current " +
    "Exportable List itself was not opened."),
  row("DC", "D.C. Code § 31-2502.40(a), (b)", "https://code.dccouncil.gov/us/dc/council/code/sections/31-2502.40", "search-no-count", null, false, "duly authorized insurers", "A surplus line licensee may place with unauthorized insurers only after diligent effort fails to get " +
    "the kind of cover needed from authorized insurers; placing without that effort is grounds to revoke " +
    "or refuse renewal of the license. No number of declinations is named.", "not-stated", "", "", "Monthly affidavit filed with the department by the 10th of the following month listing each risk, amount, " +
    "premium and insurer, and stating that diligent effort failed to obtain the cover from authorized insurers; " +
    "the licensee also keeps a separate account open to the Commissioner.", "No exempt commercial purchaser or export list provision appears in § 31-2502.40; other D.C. chapters " +
    "(e.g. any NRRA-conforming law elsewhere in Title 31) were not searched. DISB's surplus line page repeats " +
    "the diligent effort and monthly affidavit duties."),
  row("DE", "18 Del. C. §§ 1912, 1914, 1915, 1923(a)(14); Surplus Lines Insurers Bulletin No. 24 (Docket 5917-2026)", "https://delcode.delaware.gov/title18/c019/sc02/index.html", "search-no-count", null, false, "insurers admitted and actually writing that kind and class of insurance in Delaware", "The full amount must not be procurable from admitted insurers after diligent effort; the surplus lines " +
    "broker must ensure the effort is made, and only a surplus lines broker or Delaware-licensed producer " +
    "may do the search. The statute leaves the degree of effort to Commissioner regulation and names no number.", "yes", "Under § 1915 the Commissioner may, after a hearing, declare classes eligible for export without § 1912 " +
    "compliance. An Export List (Docket 5917-2026, effective April 13, 2026; Bulletin No. 24) lists about " +
    "20 classes, e.g. amusements, demolition, fireworks, flood, pollution, vacant buildings.", "Exempt commercial purchaser: no diligent effort needed after disclosure that admitted cover may be available " +
    "and a written request for nonadmitted placement (§ 1914). Placements for a risk purchasing group under " +
    "Chapter 80 are also exempt from the diligent effort requirement (§ 1912(c)(2)).", "Broker keeps a written statement of the diligent effort and its results on the Commissioner's form (SL-1923, " +
    "Statement of Diligent Effort), open to public inspection, with the policy materials in the broker's " +
    "office (§ 1923(a)(14)). Export-list placements need a memorandum filed as the Commissioner directs (§ " +
    "1915(b)).", "The Commissioner's regulation setting the degree of effort (§ 1912(d)) was not found or read. A 2017 " +
    "department consumer handout says an agent who received three declinations can go to surplus lines, but " +
    "that is a description, not a rule, so no count is given. Export list Exhibit A read in the bulletin " +
    "PDF."),
  row("FL", "Fla. Stat. §§ 626.914, 626.916 (2026), as amended by ch. 2025-145", "https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0600-0699/0626/Sections/0626.916.html", "none", null, false, "", "The 2026 statutes no longer require diligent effort: § 626.914 no longer defines it and § 626.916's export conditions now cover only rate, policy form, deductibles and a signed disclosure. The Senate bill summary for HB 1549 (2025) says the diligent effort duties were removed effective July 1, 2025.", "not-stated", "", "", "No search record required in the sections read; the insured must sign or otherwise document an acknowledgment of the prescribed surplus lines disclosure (§ 626.916(1)(d)).", "Read §§ 626.914 and 626.916 only (both with history notes ending ch. 2025-145) and the official Senate bill summary for HB 1549; that ch. 2025-145 is HB 1549 is inferred, not confirmed. Other Part VIII sections were not searched for any remaining search duty."),
  row("HI", "HRS §431:8-301(a)(2) and (b); §431:8-312(b)", "https://www.capitol.hawaii.gov/hrscurrent/Vol09_Ch0431-0435H/HRS0431/HRS_0431-0008-0301.htm", "search-no-count", null, false, "admitted insurers that write the kind and class of coverage in Hawaii", "Coverage may go to an unauthorized insurer only if the full amount or kind cannot be had from authorized " +
    "insurers, after a diligent search among authorized insurers actually writing that kind and class, made " +
    "at each placement and each renewal. No number of insurers is named.", "not-stated", "", "No search is needed for an exempt commercial purchaser once the broker has disclosed that admitted coverage " +
    "may or may not be available and the purchaser then asks in writing for the unauthorized placement.", "For each contract the broker keeps a written statement of the diligent efforts made by the broker or " +
    "producer to place it with authorized insurers, open to the commissioner for at least five years after " +
    "the contract ends (§431:8-312).", "Read §431:8-301 and §§431:8-302 to -316 headings plus -312 and -313 in full on the legislature's current " +
    "HRS pages. No export list provision found in that part. Hawaii Administrative Rules were not read. The " +
    "official page was fetched directly; WebFetch was refused (403)."),
  row("IA", "Iowa Code §515I.3(1)(c), §515I.9; 191 IAC 21.3(3)", "https://www.legis.iowa.gov/docs/code/515I.pdf", "search-no-count", null, false, "admitted insurers", "Placement with a nonadmitted or domestic surplus lines insurer is allowed only if, unless exempt, a " +
    "diligent search shows the full amount or type cannot be had from an admitted insurer. Neither the statute " +
    "nor the rule names a number; the division's optional tracking form has lines for three declining admitted " +
    "companies.", "not-stated", "", "Exempt commercial purchaser: no search after disclosure that admitted coverage may be available and the purchaser's later written request (§515I.9).", "The annual sworn report due March 1 may include evidence of the diligent search (191 IAC 21.3(3)). The " +
    "division offers an optional Surplus Lines Diligent Search Form (attestation, three declining admitted " +
    "companies with NAIC codes and reasons); other formats are allowed.", "Read Iowa Code 2026 chapter 515I and 191 IAC chapter 21 (IAC 2/5/25) on legis.iowa.gov, and the division's " +
    "surplus lines page and form on iid.iowa.gov. The three-company line is on an optional form, not a rule, " +
    "so declinations is left empty."),
  row("ID", "Idaho Code §§41-1214(2), (4), (5), 41-1215, 41-1216; IDAPA 18.06.06.010.01 and .019", "https://adminrules.idaho.gov/rules/current/18/180606.pdf", "count", 1, false, "an admitted insurer writing the type of coverage in Idaho (or, if none writes it, the one judged most likely to accept)", "Statute requires a diligent search among authorized insurers actually writing the kind and class. The " +
    "department rule deems it done when the broker or referring producer submits the risk to at least one " +
    "authorized insurer writing that coverage in Idaho; if none writes it, to one the broker judges most " +
    "likely to accept.", "yes", "The director may by order or rule declare classes eligible for export without the search or affidavit " +
    "(§41-1216); the rule refers to an Open Lines for Export list, and risks not on it need the full filings.", "Exempt commercial purchaser: no search needed after the disclosure that admitted coverage may or may " +
    "not be available and the purchaser's later written request (§41-1214(4)).", "Broker signs an affidavit, in a form the director sets, showing facts on eligibility for export and " +
    "files it within 30 days after receiving the policy (§41-1215); filings go to the delegated contractor " +
    "within 30 days (rule .018). Records of exempt-purchaser compliance are kept under §41-1227 for five " +
    "years.", "The rule counts submissions, not written declinations; a risk is exportable only if the coverage cannot " +
    "be had from authorized insurers. The current Open Lines for Export list itself was not read. Statute " +
    "pages read on legislature.idaho.gov; rule PDF read on adminrules.idaho.gov (current)."),
  row("IL", "215 ILCS 5/445(1) and (1.5)(e)-(h), (5); 50 Ill. Adm. Code 2701.50, 2701.60, 2701.70", "https://ilga.gov/ftp/JCAR/AdminCode/050/050027010000500R.html", "count", 3, true, "authorized insurers engaged in writing the type of coverage sought in Illinois", "Diligent effort is deemed made when the surplus line producer or referring producer submits the risk " +
    "to three or more authorized insurers writing that coverage in Illinois. If no authorized insurer writes " +
    "it, the risk goes to those judged most likely to accept, with no number set. Only some declination reasons " +
    "qualify (2701.70).", "not-stated", "", "No diligent effort for an exempt commercial purchaser after disclosure and its written request; none " +
    "for a non-personal-lines risk referred by an unaffiliated Illinois-licensed producer (commercial wholesale); " +
    "master policies and program business may do the effort once a year. Ocean marine, railroad and some " +
    "aircraft risks fall outside the surplus line law.", "The producer keeps, with the policy copy, a record naming the authorized insurers and the people at " +
    "each who declined; if the referring producer made the effort, a written statement signed by that producer. " +
    "Submitting the contract to the Surplus Line Association of Illinois certifies the effort was made. Records " +
    "kept 7 years.", "Statute 215 ILCS 5/445 (Source: P.A. 104-91, eff. 1-1-26) and rule sections read on ilga.gov; the Surplus " +
    "Line Association of Illinois is named in §445(5). Declinations for premium differences or artificial " +
    "splitting of coverage do not qualify. WebFetch was refused (403); pages fetched directly from ilga.gov."),
  row("IN", "IC 27-1-15.8-3(a); IC 27-1-15.8-4(b)", "https://iga.in.gov/laws/2025/ic/titles/27#27-1-15.8-3", "search-no-count", null, false, "insurers authorized and licensed in Indiana", "A surplus lines producer may place coverage with insurers not authorized in Indiana when, after diligent " +
    "effort judged to the department's satisfaction, the amount desired cannot be had from Indiana-authorized " +
    "insurers. The statute names no number of insurers.", "not-stated", "", "", "By the 20th of each month the producer files a monthly affidavit with the department listing the prior " +
    "month's placements, including a statement that diligent effort failed to find the full amount from an " +
    "authorized insurer and that the placement was not made for a lower rate.", "Read IC 27-1-15.8-3 and -4 in the 2025 Indiana Code on iga.in.gov (rendered in a browser; the site needs " +
    "scripts). A search of the Title 27 text found no exempt commercial purchaser provision. The department's " +
    "surplus lines page says a specific declination is needed from a certain number of admitted companies " +
    "writing the coverage (or those most likely to write it if none does) but names no number. Indiana Administrative " +
    "Code not read."),
  row("KS", "K.S.A. 40-246b(b), 40-246g, 40-246i(a); K.A.R. 40-8-2, 40-8-7, 40-8-11", "https://ksrevisor.gov/statutes/chapters/ch40/040_002_0046b.html", "search-no-count", null, false, "regularly admitted insurers", "The licensed excess lines agent must be unable, after diligent effort, to secure the insurance from " +
    "admitted companies; a rate difference alone is not grounds. No number of insurers is named. Rules bar " +
    "splitting coverage to make part unacceptable and set when partly declined risks may go nonadmitted.", "not-stated", "", "Exempt commercial purchasers (as defined in K.S.A. 40-246i) need not have the signed statement filed " +
    "after disclosure and their written request; the department says they are exempt from the diligent search. " +
    "The department treats coverage eligible through the FAIR Plan and similar plans as available unless " +
    "the plan declines in writing.", "Agent files a sworn affidavit or statement by March 1 each year that diligent effort failed for the " +
    "prior year's placements (K.S.A. 40-246b(b); K.A.R. 40-8-7), now through SLIP+. Agent keeps a record " +
    "book and a copy of the combined affidavit-annual statement (K.A.R. 40-8-11), and gets the insured's " +
    "signed consent on the department's form.", "Statutes read on ksrevisor.gov (40-246b amended L. 2025); regulations read as PDFs on insurance.ks.gov; " +
    "department guidance read on insurance.kansas.gov in a browser (curl was refused)."),
  row("KY", "KRS 304.10-040, 304.10-050, 304.10-060, 304.10-020; 806 KAR 10:030 Section 1", "https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=48237", "search-no-count", null, false, "authorized insurers that actually write that kind and class of insurance in Kentucky", "A licensed agent with the right lines of authority must, after diligent effort, have been unable to " +
    "get the full amount from an authorized insurer that actually writes that kind and class in Kentucky; " +
    "only the excess may be exported. No number of insurers is named.", "yes", "The commissioner may by order, after a hearing, declare classes eligible for export without the diligent " +
    "effort or affidavit; the broker files a memorandum for each such placement (KRS 304.10-060).", "Exempt commercial purchaser: no diligent effort after disclosure and the purchaser's later written request " +
    "(KRS 304.10-040(2)). The surplus lines law does not apply to reinsurance, ocean marine and foreign trade, " +
    "wholly out-of-state risks, interstate railroads and certain aircraft (KRS 304.10-020).", "At placement the broker executes an affidavit showing facts on export eligibility (KRS 304.10-050), " +
    "filed electronically as the Kentucky Surplus Lines Affidavit of Insurance Transactions within 15 days " +
    "after the invoice or effective date, whichever is later (806 KAR 10:030).", "Statutes read as official PDFs from apps.legislature.ky.gov; regulation read on its KAR page. Whether " +
    "any open-lines order is now in effect was not checked; the export field reflects the statute's authority " +
    "only."),
  row("LA", "La. R.S. 22:432", "https://www.legis.la.gov/Legis/LawPrint.aspx?d=507049", "none", null, false, "", "Surplus lines insurance must go through a licensed surplus lines broker but may be procured without regard to whether authorized insurers offer the coverage, so no search of the admitted market is required.", "not-stated", "", "", "", "Current R.S. 22:432 read on legis.la.gov; its history cites Acts 2013, No. 203 and Acts 2015, No. 193. Other surplus lines sections and LDI bulletins were not read for this field (an LDI bulletin page was refused)."),
  row("MA", "M.G.L. c. 175, s. 168(b)-(d)", "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXXII/Chapter175/Section168", "search-no-count", null, false, "companies admitted to transact insurance in Massachusetts", "A special insurance broker may place with an unauthorized company only the amount that could not be " +
    "obtained from admitted companies after a diligent effort; the law names no number of declinations.", "not-stated", "", "No affidavit is needed for an exempt commercial risk or policyholder (as described in s. 224) that acknowledges " +
    "in writing that the insurer is not admitted in Massachusetts.", "The broker files an affidavit with the commissioner within 20 days stating the coverage could not be " +
    "obtained from admitted companies after diligent effort; the broker keeps a separate account of the business " +
    "and a copy of any exempt-policyholder acknowledgment.", "Read only s. 168 of the General Laws. The Division of Insurance surplus lines FAQ page and its affidavit " +
    "forms (including the insured's form BR-7) refused automated access (403) and were not read. The section " +
    "excludes accident and health, workers' compensation and compulsory motor vehicle liability from this " +
    "placement route."),
  row("MD", "Md. Code, Ins. §3-306(a)(2), (a)(4), (c); §3-306.1; §3-307", "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gin&section=3-306.1&enactments=false", "count", 3, true, "authorized insurers writing the kind and class of insurance in Maryland", "The search is deemed done when three authorized insurers writing that kind and class decline and the " +
    "declinations are in the affidavit. A producer must also get a declination from each appointing insurer " +
    "it knows writes that class broadly. Health care provider liability needs three or more broad writers " +
    "unable to cover; personal lines renewals need a new search.", "yes", "No search is required for coverage on the Commissioner's list of eligible surplus lines coverages.", "Exempt commercial purchaser: no search after disclosure that admitted coverage may or may not be available " +
    "and the purchaser's later written request.", "The surplus lines broker or originating producer personally signs an affidavit at placement setting " +
    "out the facts, including the declinations, and files it with the Commissioner by the 45th day after " +
    "the quarter ends; for short-term medical, each declining insurer's reason is listed (§3-307).", "Read §§3-306, 3-306.1, 3-307 and 24-206 on mgaleg.maryland.gov. COMAR and the current export list itself " +
    "were not read. Renewal of an initially eligible health care liability risk is allowed with yearly notice " +
    "even if three broad writers later appear (§3-306(c))."),
  row("ME", "24-A M.R.S. §2004(4), §2002-A(3), §2006", "https://legislature.maine.gov/statutes/24-A/title24-Asec2004.html", "search-no-count", null, false, "authorized insurers", "Surplus lines may be used only if the coverage is not available after a diligent effort to place it " +
    "with authorized insurers, it is needed to protect a Maine risk, and an authorized insurer could lawfully " +
    "write it. No number of insurers is named; the Bureau says the effort is repeated at the end of the first " +
    "term.", "yes", "The superintendent may by order, after a hearing, declare classes eligible for export without the diligent " +
    "effort; the producer files a memorandum for each such placement (§2006).", "No diligent effort for wet marine and transportation, risks wholly outside Maine, interstate railroads, " +
    "certain aircraft, and exempt commercial purchasers after disclosure and their written request (§2002-A(3)). " +
    "The Bureau's FAQ adds liability insurance bought through a risk purchasing group.", "", "Statutes read on legislature.maine.gov (data extracted 10/05/2026, includes PL 2025 c. 348). The general " +
    "record-keeping section (§2015) names no search record; Bureau rules and Bulletins 378 and 457 were not " +
    "read (bulletin links returned 404). Whether any open-lines order is now in effect was not checked."),
  row("MI", "MCL 500.1910 (and 500.1905, 500.1913 in chapter 19 of the Insurance Code)", "https://www.legislature.mi.gov/documents/mcl/pdf/MCL-500-1910.pdf", "search-no-count", null, false, "authorized (admitted) insurers", "Placement with an unauthorized insurer is barred when an authorized insurer offers the coverage. Coverage " +
    "the licensee cannot get after a diligent search among authorized insurers is presumed unavailable; coverage " +
    "readily available from 3 or more authorized insurers at competitive terms is presumed available. No " +
    "declination count is named.", "yes", "The commissioner keeps a list, published at least quarterly, of lines found generally unavailable from " +
    "authorized insurers; anyone may ask in writing to add or remove a line.", "", "The licensee keeps a separate account of each transaction and files certified evidence of them with " +
    "the commissioner, or a designated association, as the commissioner prescribes; the statute names no " +
    "search affidavit.", "Read MCL 500.1910 and the chapter 19 PDF on legislature.mi.gov (rendered Dec 2026). The chapter text " +
    "read contains no exempt commercial purchaser provision; the DIFS FAQ pages on surplus lines and the " +
    "federal Nonadmitted and Reinsurance Reform Act refused automated access (403) and were not read. Certain " +
    "lines (no-fault auto, private passenger auto physical damage, some homeowners, most workers' compensation) " +
    "are presumed available from authorized insurers."),
  row("MN", "Minn. Stat. 60A.201, subds. 1-3, 5, 6", "https://www.revisor.mn.gov/statutes/cite/60A.201", "search-no-count", null, false, "licensed (admitted) insurers", "A surplus lines broker may not place with a nonadmitted insurer when a licensed insurer offers the coverage. " +
    "Coverage the broker cannot get after a diligent search among licensed insurers is presumed unavailable; " +
    "coverage readily available from 3 or more licensed insurers at competitive terms is presumed available. " +
    "No declination count is named.", "not-stated", "", "No diligent search for an exempt commercial purchaser that was told admitted coverage may exist and " +
    "later asked in writing for the nonadmitted placement. Coverage is deemed unavailable from licensed insurers " +
    "when an unaffiliated Minnesota licensed producer referred the risk to the surplus lines broker.", "", "Read the 2026 Minnesota Statutes text of 60A.201 on the Revisor's site. Other sections of the Surplus " +
    "Lines Insurance Act (filings, records) were not read, so no record or affidavit is listed. Certain lines " +
    "(mandatory auto, private passenger physical damage, owner-occupied dwellings under $500,000, most workers' " +
    "compensation) are presumed available from licensed insurers."),
  row("MO", "RSMo 384.017, 384.021.2, 384.048", "https://revisor.mo.gov/main/OneSection.aspx?section=384.017", "search-no-count", null, false, "admitted insurers actively writing that class of insurance in Missouri", "Surplus lines placement is allowed only when the full amount or kind of insurance cannot be obtained " +
    "from admitted insurers actively writing that class in Missouri. It counts as obtainable if an admitted " +
    "market can meet the insured's needs on coverage type and on security and service quality. No declination " +
    "count is named.", "not-stated", "", "No due diligence search for an exempt commercial purchaser that was told admitted coverage may exist " +
    "and later asked in writing for the nonadmitted placement (384.021.2).", "Licensees keep a full record of each surplus lines contract (policy copy, terms, premiums, insured and " +
    "insurer, application, insurer correspondence), open to the director for at least 3 years after the contract " +
    "ends; no search affidavit is named in the sections read.", "Read 384.017, 384.021 and 384.048 (effective 2014 and 1989) on the Revisor's site. Other chapter 384 " +
    "sections and any Department of Commerce and Insurance regulations or forms were not read (the department's " +
    "document link returned 429)."),
  row("MT", "MCA 33-2-302(2) and 33-2-303 (Montana Code Annotated 2025)", "https://mca.legmt.gov/bills/mca/title_0330/chapter_0020/part_0030/section_0020/0330-0020-0030-0020.html", "count", 3, true, "authorized insurers actually writing that line in Montana", "The producing producer must make a diligent effort to place the business with at least 3 authorized " +
    "insurers actually writing the line in Montana. When fewer than 3 write it, searching that smaller market " +
    "is enough.", "yes", "A kind of insurance on the current approved risk list needs no search; the list is one of the stated ways to show unavailability.", "No search is needed for natural disaster multiperil insurance; when an authorized insurer's quoted rate " +
    "is at least 10% above an eligible unauthorized insurer's, with a disclosure in a commissioner-approved " +
    "form; or for an exempt commercial purchaser that was told admitted coverage may exist and later asked " +
    "in writing for the placement.", "Each contract is filed with a commissioner-prescribed submission form (to the commissioner, or the clearinghouse " +
    "under a multistate agreement) that reports the producer's diligent efforts with authorized insurers " +
    "and their results; filed forms are open to public inspection.", "Read 33-2-302 and 33-2-303 in the 2025 code on mca.legmt.gov. The figure is a minimum number of authorized " +
    "insurers to try; the statute speaks of a diligent effort with them rather than of declinations. The " +
    "commissioner's rules on the submission form and the approved risk list itself were not read."),
  row("NC", "N.C. Gen. Stat. 58-21-15, 58-21-16, 58-21-35(a)(7a)", "https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_58/GS_58-21-15.html", "search-no-count", null, false, "admitted insurers actually writing that kind and class of insurance in North Carolina", "Surplus lines placement only when the full amount or kind of coverage cannot be had from admitted insurers, after a diligent search among admitted insurers actually writing that kind and class in the state. No number of declinations is named.", "not-stated", "", "No search for an exempt commercial purchaser (58-21-16) after disclosure that admitted coverage may be available and the purchaser's written request.", "Licensee's report filed within 30 days of placement with the Commissioner or stamping office includes an acknowledged statement of compliance with 58-21-15 or 58-21-16.", "Read Article 21 of Chapter 58 on ncleg.gov; North Carolina administrative rules (11 NCAC) were not read."),
  row("ND", "N.D. Cent. Code 26.1-44-02(2), 26.1-44-03(3); 26.1-44-03.3 repealed by S.L. 2025 ch. 279", "https://ndlegis.gov/cencode/t26-1c44.pdf", "search-no-count", null, false, "admitted insurers actually writing that type of insurance in North Dakota", "The surplus lines producer must be aware either that the full amount and type is not available from admitted insurers writing it in the state, or that a North Dakota licensed producer referred the risk. No number of declinations is named.", "not-stated", "", "No due diligence search for an exempt commercial purchaser after disclosure and the purchaser's written request. The separate section titled exemption from diligent search (26.1-44-03.3) was repealed in 2025.", "", "The chapter names no affidavit or record of the search; producers file quarterly reports of placement and keep a record of each contract (26.1-44-02, 26.1-44-06). North Dakota administrative rules were not read."),
  row("NE", "Neb. Rev. Stat. 44-5510 and 44-5511", "https://www.nebraskalegislature.gov/laws/statutes.php?statute=44-5510", "search-no-count", null, false, "admitted insurers", "Nonadmitted insurance may be procured through a surplus lines licensee when the applicant cannot obtain " +
    "the insurance it considers reasonably necessary from an admitted insurer; the licensee's report includes " +
    "a sworn statement that admitted coverage could not reasonably be obtained. No declination count is named.", "not-stated", "", "No due diligence search for an exempt commercial purchaser with Nebraska as home state that was told " +
    "admitted coverage may exist and later asked in writing for the nonadmitted placement; the sworn statement " +
    "is not required for such placements.", "The licensee's quarterly report to the department includes a sworn statement that the coverage could " +
    "not reasonably be obtained from an admitted insurer (not required for exempt commercial purchasers). " +
    "The insured gives written consent and a guaranty-association acknowledgment within 30 days of the effective " +
    "date.", "Read 44-5508, 44-5510 and 44-5511 on the Legislature's site. The statutes read do not define the search " +
    "or name a number. The department's 2011 bulletin CB-126 on the federal act appears to be marked withdrawn " +
    "and was not used. Department regulations were not read."),
  row("NH", "RSA 405:24, III", "https://gc.nh.gov/rsa/html/XXXVII/405/405-24.htm", "search-no-count", null, false, "admitted companies", "Surplus lines coverage is limited to the amount the producer cannot place with an admitted company, and may not be placed until the producer has satisfied the commissioner that it cannot be procured from an admitted company. The statute names no number of declinations.", "not-stated", "", "", "", "Read RSA 405:24 (history through 2025) and searched the chapter 405 text; it has no exempt commercial purchaser, declination or affidavit wording. The Insurance Department surplus lines page and an older department registration guide said to mention three denials refused automated access (403) and were not read, so no count is given."),
  row("NJ", "N.J.A.C. 11:1-33.2, 11:1-33.3 and 11:1-34.6, as stated by DOBI Bulletin 08-11 and the DOBI Surplus Lines Portable Answer Book", "https://www.nj.gov/dobi/division_insurance/pdfs/sl_portableanswerbook.pdf", "count", 3, false, "authorized insurers that write the line requested and might consider the risk", "Unless the coverage is on the Exportable List, the originating producer must make a diligent effort: " +
    "the risk must be declined by 3 authorized insurers that write that kind of coverage in New Jersey. A " +
    "declination from an insurer that does not write the line does not count. Contacts on substantially similar " +
    "risks within 30 days may be used.", "yes", "The Exportable List (N.J.A.C. 11:1-34.6) names coverages with no adequate admitted market that may go " +
    "to surplus lines without the diligent effort; legal and medical malpractice liability are carved out " +
    "and still need 3 declinations. The list is reviewed at an annual hearing.", "", "The originating producer completes form SLPS-6-CERT-1 (Certification of Effort to Place Risk with Authorized " +
    "Insurer), listing insurers contacted and results, and gives it to the surplus lines agent within 30 " +
    "business days; both keep it at least 5 years for the commissioner.", "The rule text of N.J.A.C. 11:1-33 itself could not be opened on an official site; the figures come from " +
    "the department's answer book (undated, current SLIP era) and Bulletin 08-11 (June 2008), which states " +
    "the 11:1-33.2 definition. N.J.A.C. 11:1 was readopted effective Feb 18, 2026 (notice read). A 2011 department " +
    "notice said 11:1-33 did not yet reflect the federal exempt commercial purchaser procedure and that the " +
    "federal act controls; no state ECP text was read."),
  row("NM", "13.19.2.17 and 13.19.2.19 NMAC; OSI Bulletin 2023-012 (citing 59A-14-3 NMSA 1978)", "https://www.srca.nm.gov/wp-content/uploads/attachments/13.019.0002.pdf", "search-no-count", null, false, "insurers authorized in New Mexico", "Producers must make a diligent search of the authorized market before a surplus lines placement; the " +
    "rule and bulletin name no number of declinations. The rule's affidavit form also allows a broker to " +
    "rely on having tried at least four authorized insurers for that coverage within the past year.", "no", "OSI Bulletin 2023-012 (May 19, 2023) rescinded the earlier export list bulletin 2015-007 and says the " +
    "diligent search applies before any surplus lines placement.", "", "Producing broker keeps files documenting the search and gives the surplus lines broker a sworn producing " +
    "broker affidavit (form in 13.19.2.19 NMAC) within 15 days of policy issuance.", "The statute (59A-14-3 and 59A-14-11 NMSA 1978) could not be opened on the official compilation (NMOneSource " +
    "refused access), so any statutory exemption such as exempt commercial purchasers is not covered here. " +
    "The 13.19.2 NMAC text read dates from 1999 (recompiled 2001); the statute's 2017 change to a signed " +
    "diligent-efforts statement may have overtaken the affidavit form."),
  row("NV", "NAC 685A.215 and 685A.240; NRS 685A.040, 685A.050, 685A.060", "https://www.leg.state.nv.us/nac/nac-685a.html", "count", 3, false, "insurers marketing that line or class of insurance in Nevada", "Coverage may go to surplus lines only if not readily obtainable from admitted insurers after diligent " +
    "effort; the broker shows that at least 3 insurers marketing that line or class in Nevada declined. Rate " +
    "differences alone, or a refusal to write a combined form, do not show unavailability.", "yes", "The commissioner may declare open lines eligible for export where no adequate admitted market exists; " +
    "coverages on that list need no declination statements on the report.", "The diligent effort and declination rule does not apply to an exempt commercial purchaser (statute: " +
    "after disclosure and the purchaser's written request).", "Within 90 days of placement the broker files a report showing the placement is eligible for export, " +
    "affirming admitted coverage was unavailable and including statements of declinations (not needed for " +
    "open-lines coverage); the report is kept for examination for 5 years.", "Read NRS chapter 685A and NAC chapter 685A on the Legislature's site. Whether the 90-day report goes " +
    "to the commissioner or a stamping organization was not confirmed from the text read."),
  row("NY", "N.Y. Insurance Law 2118(a)(3), (a)(4) and (c)(1); export list under 11 NYCRR 27.3(g)", "https://www.nysenate.gov/legislation/laws/ISC/2118", "count", 3, true, "authorized insurers writing the kind of insurance requested", "Diligent effort means three declinations from authorized insurers. The superintendent may set a different " +
    "number for particular coverages after a hearing, reviewed at least yearly, and declinations from affiliated " +
    "insurers generally do not count separately.", "yes", "DFS publishes a current export list under Regulation 41 section 27.3(g) (e.g. ski area liability, excess " +
    "flood, large commercial property); the statute lets the superintendent find that no declinations are " +
    "needed for particular coverages. The DFS page itself does not spell out the list's effect.", "No search for an exempt commercial purchaser if the licensee disclosed that admitted coverage may be " +
    "available and the purchaser then asked in writing for the nonadmitted placement.", "Licensee's affidavit under penalty of perjury naming each declining insurer, date and NAIC code, filed " +
    "with the superintendent; licensee keeps files supporting the declinations.", "Regulation 41 (11 NYCRR 27) text itself was not read; the DFS regulation PDF found was not machine-readable. " +
    "Section 2118(b)(1) shows two versions split at July 1, 2029 (one adds an insured's statement); the page " +
    "labels are ambiguous, so the insured-statement timing is not stated here."),
  row("OH", "Ohio Rev. Code 3905.33(B), (C) (version effective March 20, 2019)", "https://codes.ohio.gov/ohio-revised-code/section-3905.33", "count", 5, false, "authorized insurers the agent represents that normally write that kind of coverage", "The agent must contact at least five authorized insurers it represents (all of them if it represents " +
    "fewer than five); due diligence is presumed when each contacted insurer declines, and no answer within " +
    "ten days counts. Only an Ohio-licensed agent may do it.", "not-stated", "", "Not required when placing through a risk purchasing group or risk retention group, or for an exempt " +
    "commercial purchaser after disclosure and the purchaser's written request.", "Agent obtains the insured's signed statement on the superintendent's form (no notary) and sends the " +
    "original to the surplus lines broker within 30 days of the policy's effective date; broker and agent " +
    "keep it at least five years.", "House Bill 792 (136th General Assembly) would amend 3905.33 to let some coverage be placed without due " +
    "diligence; as read today it had passed the House and was in Senate committee, not law."),
  row("OK", "36 O.S. 1106, 1106.1, 1106.2; Oklahoma Insurance Department Surplus Lines Broker FAQs (Feb. 2, 2026), questions 14-15", "https://www.oid.ok.gov/wp-content/uploads/2026/02/260202_Surplus-Lines-Broker-FAQs.pdf", "search-no-count", null, false, "insurers in the admitted market", "Brokers must look into the admitted market to make sure the coverage cannot be had there. The Department " +
    "recommends but does not require at least three admitted-market searches; the law names no number.", "no", "The Department says Oklahoma has no export list.", "No search for an exempt commercial purchaser (15 U.S.C. 8205) or for flood insurance placed with a surplus lines insurer (36 O.S. 1106.2).", "No affidavit or set form is required or filed; the Department says brokers should keep documentation of their search.", "The Department's FAQ gives the three-search figure as a recommendation, not a requirement. 36 O.S. 1106 " +
    "(read on the Oklahoma Senate's Title 36 PDF) requires an inquiry in the market available to the producer " +
    "and names no number; 1106.1 holds the exempt commercial purchaser exception and 1106.2 the flood exception."),
  row("OR", "ORS 735.410(1)(b), (2), (4); ORS 735.425(1)(b), (2); DFR Bulletin 2026-1", "https://www.oregonlegislature.gov/bills_laws/ors/ors735.html", "search-no-count", null, false, "insurers authorized and actually writing that kind and class of insurance in Oregon", "A diligent search must first be made among authorized insurers actually writing that kind and class " +
    "in the state, finding the full amount or kind is not available. The statute names no number; a 2026 " +
    "Division bulletin describes the search as generally done after rejections from multiple insurers.", "yes", "Since SB 829 (2025) the director may list coverages generally unavailable for affordable housing; Bulletin " +
    "2026-1 (Jan. 21, 2026) lists commercial property and general liability for qualifying affordable housing, " +
    "placeable without a search.", "No search for an exempt commercial purchaser after disclosure and the purchaser's written request.", "Within 90 days of placement the licensee files a statement on the director's standard form, signed by " +
    "the producing producer, on its diligent efforts with admitted insurers and the results; filings may " +
    "be directed to the Surplus Line Association of Oregon.", "ORS 2025 edition read. Oregon Administrative Rules chapter 836 division 71 were not read."),
  row("PA", "31 Pa. Code 124.5, 124.6, 124.7, 124.11 (under 40 P.S. 991.1604 and 991.1609)", "https://www.pacodeandbulletin.gov/Display/pacode?file=/secure/pacode/data/031/chapter124/s124.5.html", "count", 3, false, "admitted insurers writing comparable coverage in Pennsylvania", "Diligent effort is deemed made when the writing producer documents declinations from at least three " +
    "admitted insurers writing comparable coverage. A declination may be written, a record of an oral one, " +
    "no reply within 5 business days, or a record that underwriting guidelines exclude the risk; affiliates " +
    "generally count once.", "yes", "The Commissioner may keep an export list; listed coverages need no diligent search or 1609(a) declarations, " +
    "but the licensee files a transaction declaration within 45 days.", "Unique forms of coverage not available in the admitted market may be placed without the search (declaration " +
    "within 45 days). Placements for exempt commercial purchasers are reported on a declaration form.", "Writing producer's written statement of diligent effort on the Department's form to the surplus lines " +
    "licensee, which files it with its own declaration with the Department; declination records kept at least " +
    "5 years after the contract ends.", "The underlying statute (40 P.S. 991.1604, 1609, 1610(a.1)) was not read; the exempt commercial purchaser " +
    "search waiver is in 1610(a.1), which only the rule's cross-reference shows. Rule text as amended effective " +
    "Nov. 25, 2013."),
  row("RI", "R.I. Gen. Laws 27-3-38(c)", "https://webserver.rilegislature.gov/Statutes/TITLE27/27-3/27-3-38.htm", "count", 3, false, "admitted insurers (residual market mechanisms do not count)", "Affidavits must show that the insured or a licensed Rhode Island producer could not, after diligent " +
    "effort, get the full amount from at least three admitted insurers.", "not-stated", "The statute itself lists interests for which the diligent-effort affidavit is not required (see exemptions); it does not call this an export list.", "No affidavit for amusement parks and devices, environmental remediation sites, vacant or under-renovation " +
    "property, demolition, weather event cancellation, railroad liability, discontinued products, fireworks, " +
    "warehouseman's legal liability, excess property, private flood, contingent liability, or exempt commercial " +
    "purchasers under the federal act.", "Affidavits executed by both the licensee and the insured; licensee keeps a separate record of all policies and files a yearly report due April 1.", "Section history ends with P.L. 2022 ch. 404/405 (effective June 30, 2022). Department regulations were not read."),
  row("SC", "S.C. Code 38-45-90(A), (B)", "https://www.scstatehouse.gov/code/t38c045.php", "count", 1, false, "insurers licensed in South Carolina to write that line", "Eligible surplus lines insurers may write South Carolina risks that one or more insurers licensed to write that line in the state have declined; brokers must use due care in placing.", "not-stated", "", "No due diligence search for an exempt commercial purchaser after disclosure and the purchaser's written request.", "", "The one-declination wording sits in the sentence on approving eligible surplus lines insurers, not in a separate diligent search section; no affidavit of the search is named. Brokers file an annual business report within 30 days after Dec. 31. South Carolina regulations were not read."),
  row("SD", "SDCL 58-32-16, 58-32-17, 58-32-20, 58-32-42.1; Division of Insurance surplus lines page", "https://dlr.sd.gov/insurance/surplus_lines.aspx", "count", 3, false, "admitted insurers authorized for and actually writing that kind and class of coverage", "The statute bars export unless the full amount cannot be obtained, after diligent effort, from authorized " +
    "insurers writing that kind and class; only the excess over what they will write may go out. The Division's " +
    "surplus lines page says brokers need at least 3 declinations before placing business in the surplus " +
    "lines market.", "not-stated", "", "Diligent effort sections (58-32-16 to 58-32-18) do not apply to exempt commercial purchasers who were " +
    "told admitted cover may exist with more oversight and then asked in writing for a nonadmitted placement. " +
    "58-32-18 also allows export when the admitted quote is not competitive on premium or terms, or when " +
    "an admitted insurer takes only part of a risk.", "Broker signs an affidavit, on the director's form, stating facts showing the risk was eligible for export, " +
    "filed within 30 days (58-32-20). The director may substitute a uniform report (58-32-42.1); the Division " +
    "says reporting to SLIP+ within 30 days of the policy's effective date satisfies the affidavit requirement.", "The number 3 comes from the Division of Insurance web page, not from the statute; SDCL 58-32-17 itself " +
    "names no number. South Dakota's administrative rules (ARSD 20:06) were not searched for a surplus lines " +
    "diligent-effort rule. Bulletin 12-06 (5 Dec 2012) was read; it covers Clearinghouse filing only. For " +
    "the two life/health exceptions (disability above admitted limits, health care abroad), the Division " +
    "asks for the policy and 3 declinations to be emailed for verification."),
  row("TN", "Department of Commerce and Insurance, Surplus Lines Declination Requirement (coverage code table); Surplus Lines Filing Procedures", "https://www.tn.gov/commerce/insurance/types-of-insurance-companies/surplus-lines/declination-requirement.html", "count", 1, true, "declining carriers reported with each new and renewal surplus lines policy, by coverage code", "The department's table sets a minimum number of declining carriers per coverage code for every new and " +
    "renewal policy. Of 121 codes, 81 need 1 (most commercial lines) and 39 need 3 (homeowners and other " +
    "personal lines, professional E&O, apartments, fire, identity theft, accident and health, among others). " +
    "Surety shows N/A.", "not-stated", "", "", "Policies are filed through the SLAS Clearinghouse SLIP within 30 days of the effective date; the surplus " +
    "lines agent submits one quarterly affidavit (attestation) in SLIP covering all policies filed that quarter, " +
    "due May 15, Aug 15, Nov 15 and Feb 15.", "The statute (Tenn. Code Ann. 56-14-105, diligent effort and the exempt commercial purchaser exception) " +
    "was NOT read: the official code is hosted by LexisNexis and the 2011 public chapter PDF on the Secretary " +
    "of State's site returned 403. So the statutory wording, any exempt commercial purchaser exception and " +
    "any export provision are not covered here. declinations=1 is the figure for most codes; the code-level " +
    "table on the source page gives each line's number. A department procedures PDF said to set a 3-carrier " +
    "general minimum now returns 404 and was not read."),
  row("TX", "Tex. Ins. Code 981.004, 981.0031, 981.215", "https://tcss.legis.texas.gov/resources/IN/htm/IN.981.htm", "search-no-count", null, false, "insurers authorized for and actually writing that kind and class of coverage in Texas", "A surplus lines placement is allowed only if the full amount cannot be obtained, after a diligent effort, " +
    "from an authorized insurer that writes that kind and class in Texas, and only for the amount above what " +
    "authorized insurers will write. The code names no number of declinations.", "not-stated", "", "No diligent effort needed for an exempt commercial purchaser (981.0031) or an industrial insured after " +
    "the agent's disclosure and the insured's written request (industrial insured also needs an insurer rated " +
    "A- or better by A.M. Best). Flood cover from an A- or better insurer is exempt. TWIA availability does " +
    "not bar wind and hail placements. Lines exempt from rate and form filing under 2251.0031/2301.0031 are " +
    "exempt unless filing has been reinstated.", "Agent keeps a full record of each contract (981.215), including evidence of exempt commercial purchaser " +
    "or industrial insured status and compliance when no diligent effort was made; records open to the department " +
    "without notice until 3 years after the contract ends.", "Read on the Texas Legislative Council host (tcss.legis.texas.gov), which serves the statute files behind " +
    "statutes.capitol.texas.gov (that front end is JavaScript-only). 28 TAC chapter 15 current text was not " +
    "read on the Secretary of State site; a TDI 2018 rule proposal (tdi.texas.gov chptr15.pdf) was skimmed " +
    "and notes the old affidavit-of-diligent-effort filing rule was not carried forward; it states no number."),
  row("UT", "Utah Admin. Code R590-171-3, R590-171-5, R590-171-6; Utah Code 31A-15-103", "https://adminrules.utah.gov/Rule/1387", "search-no-count", null, false, "an admitted insurer the producer believes writes that type of coverage or class", "Coverages not on the export list may go to a surplus lines insurer only after a good faith effort to " +
    "place with an admitted insurer expected to write that coverage, failing for underwriting reasons or " +
    "needed terms. Price alone counts only if the admitted price is shown excessive. No number of declinations " +
    "is named.", "yes", "The commissioner keeps an export list of coverages and classes with no general admitted market, published " +
    "at least yearly; listed coverages may be placed with a surplus lines insurer without the good faith " +
    "effort step. Anyone may ask in writing, with market evidence, to add or remove a class.", "An exempt commercial purchaser (defined in R590-171-3) may buy commercial insurance from the surplus market.", "Producer documents the good faith effort: a record of the efforts plus a written statement that they " +
    "were made in good faith, kept in the surplus lines producer's and originating producer's files for at " +
    "least 3 years from inception or renewal; placement information available to the commissioner on request.", "Utah Code 31A-15-103 (effective 3 May 2023) was read in full and contains no diligent search wording; " +
    "the rule is the source. The rule names the Surplus Line Association of Utah (under 31A-15-111) as examiner. " +
    "The current export list itself was not opened. Rule page last changed per the department in early 2024."),
  row("VA", "Va. Code 38.2-4800 to 38.2-4816 (Chapter 48); 14VAC5-350 amendments, Case INS-2009-00225", "https://law.lis.virginia.gov/vacodefull/title38.2/chapter48/", "none", null, false, "", "Virginia's surplus lines chapter contains no diligent search or declination requirement. The State Corporation " +
    "Commission deleted the regulation's diligent effort definition and commercial insured waiver in 2010, " +
    "citing Chapter 212 of the 2008 Acts. Placement still must be with a Commission-approved nonadmitted " +
    "insurer.", "not-stated", "", "", "Brokers keep a record of each policy (insurer, dates, perils, risk location, premium) open to the Commission " +
    "for at least 5 years after the policy ends (38.2-4807); this is a policy record, not a search record.", "The whole of Code chapter 48 was read: no 'diligent' wording. 14VAC5-350 now shows only repealed sections " +
    "plus forms. 'none' rests on the statute's silence plus the Virginia Register entries recording the deletion; " +
    "Virginia does not state in one sentence that no search is required."),
  row("VT", "8 V.S.A. 5023, 5024, 5025; DFR FAQ on surplus lines placement", "https://legislature.vermont.gov/statutes/section/08/138/05024", "search-no-count", null, false, "admitted insurers actually transacting that kind and class of insurance in Vermont", "Surplus lines placement only if the full amount is not reasonably procurable from admitted insurers " +
    "that actually write that kind and class, and only the excess may be exported. The statute names no number, " +
    "and the Department of Financial Regulation states Vermont does not require evidence of three declinations.", "yes", "The commissioner may order any class of coverage or risk eligible for export where the admitted market " +
    "is not adequately competitive on acceptance, terms or price (5024(b)). No published list was opened.", "No due diligence search for an exempt commercial purchaser after disclosure that admitted cover may " +
    "give more protection and a written request for nonadmitted placement (5024(c)). The chapter's placement " +
    "rules do not reach life, health, annuities, reinsurance, risks whose home state is elsewhere, interstate " +
    "aircraft and railroad risks, or ocean marine type risks (5025).", "", "No affidavit or search record requirement was found in 5023-5025; quarterly verified broker reports " +
    "were mentioned in Bulletin 163 (2011) but those concern premium reporting. Regulations of the department " +
    "were not searched beyond Bulletin 163 and the FAQ page."),
  row("WA", "RCW 48.15.040, 48.15.043; WAC 284-15-030, 284-15-035", "https://app.leg.wa.gov/RCW/default.aspx?cite=48.15.040", "search-no-count", null, false, "a majority of the insurers authorized to transact that kind of insurance in Washington", "Surplus line coverage only if it cannot be procured after diligent effort among a majority of authorized " +
    "insurers for that kind of insurance, and not to get a lower rate or other competitive edge. The rule " +
    "is a majority, not a fixed number; the commissioner may set the degree of effort by regulation.", "not-stated", "", "No diligent effort for an exempt commercial purchaser after disclosure and a written request for nonadmitted " +
    "placement (48.15.043); the broker reports such placements within 60 days (WAC 284-15-035).", "Broker certifies the facts of the diligent effort, true under penalty of license suspension or revocation, " +
    "in the commissioner's format, filed within 60 days of procurement (48.15.040(5)); WAC 284-15-030 gives " +
    "the form, procurement date = later of binding or effective date.", "'Majority' cannot be expressed as one integer, so declinations is null. The rest of chapter 48.15 and " +
    "all of WAC 284-15 were read; no export list found. RCW 48.15.040 text in force since 31 Dec 2016."),
  row("WI", "Wis. Stat. 618.41; Wis. Admin. Code Ins 6.17; OCI PI-026", "https://oci.wi.gov/Pages/Consumers/PI-026.aspx", "none", null, false, "", "Neither 618.41 nor Ins 6.17 sets a diligent search or declination step. OCI's guidance says all risks " +
    "may be placed with unauthorized insurers except title, mortgage guaranty, accident and health, and workers " +
    "compensation; the commissioner may bar or restrict classes by rule where the admitted market is adequate.", "not-stated", "", "", "Agent gives the policyholder a Surplus Lines Insurance Proposal (Ins 6.17 Appendix 1) and keeps a record " +
    "of each contract (amount, property, premium, insured, insurer) open to the commissioner for 3 years " +
    "after expiry (5 years for any unlisted-insurer notice); not a search record.", "'none' rests on the statute and rule's silence plus OCI's statement that all risks may be placed (with " +
    "the named exceptions); no source sentence says 'no diligent search'. Ins 6.75 class lists referenced " +
    "by Ins 6.17(2) were not read. OCI page last updated 31 Aug 2026 per its footer."),
  row("WV", "W. Va. Code 33-12C-5; 114CSR20 sections 2.12, 4, 4A, 7 (eff. 20 Apr 2012)", "https://apps.sos.wv.gov/adlaw/csr/readfile.aspx?DocId=23595&Format=WORD&KeyWord=", "search-no-count", null, false, "admitted insurers the producer represents that customarily write that kind of insurance", "Diligent search among admitted insurers writing that type, if any do. The rule requires contacting as " +
    "many insurers as the producer represents that customarily write the coverage; a search is presumed diligent " +
    "when each insurer contacted declines. No reply within 5 business days may be treated as a decline; an " +
    "affiliate of a decliner does not count again.", "not-stated", "The rule defines an export list of classes with no general admitted market and lets the commissioner " +
    "keep one, published at least yearly; producers may advertise listed classes. The rule text read does " +
    "not itself state that listed classes skip the search; the department's list was not opened (site unreachable).", "No diligent search for an exempt commercial purchaser who signed, before placement, a document acknowledging " +
    "the disclosure and requesting nonadmitted placement (33-12C-5(b)(3); 114CSR20-4A).", "Surplus lines licensee submits a sworn notarized affidavit to the commissioner that the search was made, " +
    "kept with the contract record. The producer gives the licensee a signed statement on the commissioner's " +
    "form, with an affidavit that the insured was told of the insurer's nonadmitted status and no guaranty " +
    "fund. Written declinations or written records of oral ones kept.", "Rule read from the Secretary of State's Word copy of the active version (the PDF is a scan). wvinsurance.gov " +
    "refused connections today, so the current export list and the department's due diligence form were not " +
    "read. Statute names no number."),
  row("WY", "Wyo. Stat. 26-11-104, 26-11-106, 26-11-117; Department of Insurance surplus lines page (FAQ)", "https://doi.wyo.gov/companies/surplus-lines", "count", 3, false, "insurers admitted in Wyoming, authorized for and actually writing that kind and type of coverage", "Statute requires a diligent effort search by the producer among admitted insurers writing that kind " +
    "and type, verified by the broker, with only the excess exported and no export for lower price or better " +
    "terms. The department requires the search documented from 3 admitted insurers, full names, for each " +
    "new policy, renewal and material change.", "no", "Statute lets the commissioner, after notice and hearing, declare open lines exportable without the search " +
    "(26-11-106). The department says that as of 22 Jan 2026 no lines qualify for export.", "No search for an exempt commercial purchaser after disclosure and a written request (26-11-104(b)-(c)). " +
    "The department page says liability purchasing groups may buy liability cover for Wyoming members without " +
    "a diligent effort search.", "Producer completes the department's Statement of Diligent Effort and gives a copy to the placing broker; " +
    "broker keeps it 5 years, producer 3 years after the contract ends; not sent to the department unless " +
    "asked. Broker's quarterly affidavit report (Feb 15, May 15, Aug 15, Nov 15) includes a statement on " +
    "diligent efforts and results (26-11-117).", "The number 3 is from the department page, not the statute. The Statement of Diligent Effort form and " +
    "the export rescission notice are Google Drive links on the department page and were not opened. Statute " +
    "read from the Legislature's Title 26 PDF.")
  // ROWS-END
];
var NOT_READ = {
  // NOT-READ-START
  CO: "Every doi.colorado.gov page and PDF (regulation 2-4-1, the diligent effort form and guidance) returned 403, the Secretary of State's CCR copy could not be located, and the statute is only on a vendor host (December 11, 2026).",
  GA: "The current text of O.C.G.A. § 33-5-21 is only on a vendor-hosted code site, the legislature's bill PDF returned unreadable content, and no OCI rule or bulletin stating the search rule was found (December 11, 2026).",
  MS: "The current text of 83-21-19 and 83-21-23 could not be read on an official site, and the 2017 amending bill's text did not show which words were deleted (December 11, 2026)."
  // NOT-READ-END
};
var DILIGENT_SEARCH = {
  id: "surplus-lines-diligent-search-by-state",
  label: "state surplus lines diligent search rules",
  checkedOn: CHECKED,
  members: REF_US_STATES_DC,
  rows: ROWS,
  notCovered: REF_US_STATES_DC.filter((m) => !ROWS.some((r) => r.code === m.code)).map((m) => ({ code: m.code, reason: NOT_READ[m.code] ?? "Not yet read from an official source for this table." })),
  // OFFICIAL-HOSTS
  officialHosts: []
};
var RULES = ["count", "search-no-count", "none"];
var EXPORTS = ["yes", "no", "not-stated"];
var DS_MAX_DECLINATIONS = 10;
function dsRuleProblem(r) {
  if (!RULES.includes(r.rule)) return "unknown rule";
  if (r.rule === "count") {
    if (!Number.isSafeInteger(r.declinations) || r.declinations < 1 || r.declinations > DS_MAX_DECLINATIONS) return `a counted rule needs a whole number of declinations from 1 to ${DS_MAX_DECLINATIONS}`;
  } else if (r.declinations !== null) return "a rule with no number carries a number";
  if (typeof r.varies !== "boolean") return "varies is not true or false";
  if (r.rule === "none" && r.varies) return "a rule with no search cannot vary";
  return "";
}
function checkDsTable(table = DILIGENT_SEARCH) {
  const checks = new CheckList();
  checks.addAll(refCheckTable(table));
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const badRule = [];
  const badExport = [];
  const badText = [];
  for (const r of rows) {
    const p = dsRuleProblem(r);
    if (p) badRule.push(`${r.code} (${p})`);
    if (!EXPORTS.includes(r.exportList)) badExport.push(`${r.code} (unknown export list value)`);
    else if (r.exportList === "yes" && (typeof r.exportText !== "string" || r.exportText.trim().length < 10)) badExport.push(`${r.code} (an export list with no words for it)`);
    if (typeof r.ruleText !== "string" || r.ruleText.trim().length < 20) badText.push(`${r.code} (rule wording)`);
    if (r.rule !== "none" && (typeof r.whoDeclines !== "string" || r.whoDeclines.trim().length < 6)) badText.push(`${r.code} (who is searched)`);
    for (const k of ["whoDeclines", "exportText", "exemptText", "recordText", "notes"]) if (typeof r[k] !== "string") badText.push(`${r.code} (${k})`);
    if (r.varies && !(typeof r.notes === "string" && r.notes.trim().length >= 20) && !(typeof r.ruleText === "string" && r.ruleText.trim().length >= 40)) badText.push(`${r.code} (a number that varies with no words for how)`);
  }
  checks.that("ds-rule", `Every row names its kind of rule, and a counted rule a whole number of declinations from 1 to ${DS_MAX_DECLINATIONS} (no other row carries a number)`, badRule.length === 0, badRule.join("; "));
  checks.that("ds-export", "Every row says whether its source names an export list, with words for one it names", badExport.length === 0, badExport.join("; "));
  checks.that("ds-text", "Every row states its rule in words and who is searched", badText.length === 0, badText.join("; "));
  return checks.all;
}
var DS_STANDINGS = ["below", "at-or-above", "no-number", "no-search", "not-covered"];
var DS_MAX_LINES = 2e3;
var DS_MAX_ON_FILE = 99;
function findMember(table, raw) {
  const t = raw.trim().replace(/\.$/, "").toLowerCase();
  if (!t) return null;
  const m = table.members.find((x) => x.code.toLowerCase() === t || x.name.toLowerCase() === t);
  return m ? { code: m.code, name: m.name } : null;
}
function readLine(table, text) {
  let parts = text.split(/[,\t;]/).map((p) => p.trim());
  if (parts.length === 1) {
    const tokens = text.trim().split(/\s+/);
    const at = tokens.findIndex((tk, i) => i > 0 && /^\d+$/.test(tk));
    if (at < 0) return 'no number of declinations on the line (write it as "TX, 2")';
    parts = [tokens.slice(0, at).join(" "), tokens[at], tokens.slice(at + 1).join(" ")];
  }
  const member = findMember(table, parts[0] ?? "");
  if (!member) return `"${(parts[0] ?? "").slice(0, 40)}" is not a state's two-letter code or name`;
  const numText = (parts[1] ?? "").trim();
  if (!/^\d+$/.test(numText)) return `"${numText.slice(0, 20)}" is not a whole number of declinations`;
  const onFile = Number(numText);
  if (onFile > DS_MAX_ON_FILE) return `more than ${DS_MAX_ON_FILE} declinations on one line`;
  return { member, onFile, label: parts.slice(2).join(", ").trim().slice(0, 120) };
}
function standingOf(row2, onFile) {
  if (!row2) return { standing: "not-covered", named: null, fewer: 0 };
  if (row2.rule === "none") return { standing: "no-search", named: null, fewer: 0 };
  if (row2.rule === "search-no-count" || row2.declinations === null) return { standing: "no-number", named: null, fewer: 0 };
  const named = row2.declinations;
  return onFile >= named ? { standing: "at-or-above", named, fewer: 0 } : { standing: "below", named, fewer: named - onFile };
}
function dsCheckPlacements(text, table = DILIGENT_SEARCH) {
  const raw = typeof text === "string" ? text : "";
  const allLines = raw.split(/\r\n|\r|\n/);
  if (allLines.filter((l) => l.trim()).length > DS_MAX_LINES) throw new Error(`More than ${DS_MAX_LINES} lines: check them in parts.`);
  const byCode = new Map(table.rows.map((r) => [r.code, r]));
  const placements = [];
  const rejected = [];
  allLines.forEach((lineText, i) => {
    const t = lineText.trim();
    if (!t) return;
    const read = readLine(table, t);
    if (typeof read === "string") {
      rejected.push({ line: i + 1, text: t, reason: read });
      return;
    }
    const r = byCode.get(read.member.code) ?? null;
    const covered = r && !table.notCovered.some((g) => g.code === r.code) ? r : null;
    const s = standingOf(covered, read.onFile);
    placements.push({ line: i + 1, text: t, code: read.member.code, name: read.member.name, label: read.label, onFile: read.onFile, row: covered, named: s.named, standing: s.standing, fewer: s.fewer, varies: covered?.varies ?? false });
  });
  const totals = Object.fromEntries(DS_STANDINGS.map((s) => [s, placements.filter((p) => p.standing === s).length]));
  const fewerTotal = placements.reduce((sum, p) => sum + p.fewer, 0);
  const result = { placements, rejected, lines: placements.length + rejected.length, totals, fewerTotal };
  return { ...result, checks: verifyDsPlacements(result, raw, table) };
}
function verifyDsPlacements(r, text, table = DILIGENT_SEARCH) {
  const checks = new CheckList();
  checks.addAll(checkDsTable(table));
  const want = [];
  String(text ?? "").split(/\r\n|\r|\n/).forEach((l, i) => {
    if (l.trim()) want.push(i + 1);
  });
  const got = [...r.placements.map((p) => p.line), ...r.rejected.map((x) => x.line)].sort((a, b) => a - b);
  checks.that("ds-every-line", "Every line with something on it is read once: set beside its state, or set aside with the reason", got.join(",") === want.join(",") && r.lines === want.length, `lines ${want.length}, read ${got.length}`);
  const wrong = [];
  for (const p of r.placements) {
    let found = null;
    for (const row2 of table.rows) if (row2.code === p.code) found = row2;
    if (found && table.notCovered.some((g) => g.code === found.code)) found = null;
    let standing;
    let named = null;
    let fewer = 0;
    if (!found) standing = "not-covered";
    else if (found.rule === "none") standing = "no-search";
    else if (found.rule !== "count" || found.declinations === null) standing = "no-number";
    else {
      named = found.declinations;
      let k = p.onFile;
      while (k < named) {
        k += 1;
        fewer += 1;
      }
      standing = fewer > 0 ? "below" : "at-or-above";
    }
    if (p.standing !== standing || p.named !== named || p.fewer !== fewer || (p.row?.code ?? null) !== (found?.code ?? null)) wrong.push(`line ${p.line} ${p.code} (${p.standing}, ${p.fewer} fewer first way; ${standing}, ${fewer} fewer second way)`);
    if (!Number.isSafeInteger(p.onFile) || p.onFile < 0 || p.onFile > DS_MAX_ON_FILE) wrong.push(`line ${p.line} (declinations on file not a whole number 0 to ${DS_MAX_ON_FILE})`);
  }
  checks.that("ds-standing", "Every placement’s standing, and how many fewer than the number named, worked out again by walking the table and counting up from the number on file", wrong.length === 0, wrong.slice(0, 12).join("; "));
  const unread = r.placements.filter((p) => p.standing === "not-covered" && (p.named !== null || p.fewer !== 0)).map((p) => `line ${p.line} ${p.code}`);
  checks.that("ds-unread", "No state that was not read is given a number", unread.length === 0, unread.join(", "));
  const groupOff = DS_STANDINGS.filter((s) => r.totals[s] !== r.placements.filter((p) => p.standing === s).length);
  const sum = DS_STANDINGS.reduce((n, s) => n + (r.totals[s] ?? 0), 0);
  checks.that("ds-groups", "The groups add up to the placements read, each counted again", groupOff.length === 0 && sum === r.placements.length, groupOff.length ? `off: ${groupOff.join(", ")}` : `groups ${sum}, placements ${r.placements.length}`);
  const byState = /* @__PURE__ */ new Map();
  for (const p of r.placements) byState.set(p.code, (byState.get(p.code) ?? 0) + (p.named !== null && p.onFile < p.named ? p.named - p.onFile : 0));
  const again = [...byState.values()].reduce((a, b) => a + b, 0);
  checks.equal("ds-fewer-total", "The total fewer than the numbers named, added again state by state", again, r.fewerTotal);
  const varies = r.placements.filter((p) => p.varies).map((p) => p.code);
  checks.that("ds-varies", "No placement is in a state whose number varies by coverage or insured (one that is shows the general number; its row says how it varies)", varies.length === 0, `Varies: ${[...new Set(varies)].join(", ")}`, "warning");
  checks.that("ds-rejected", "Every line could be read", r.rejected.length === 0, `${r.rejected.length} line${r.rejected.length === 1 ? "" : "s"} set aside: ${r.rejected.slice(0, 5).map((x) => `line ${x.line}`).join(", ")}`, "warning");
  return checks.all;
}
var RULE_WORDS = { count: "Declinations", "search-no-count": "A search, no number named", none: "No search named" };
function dsRuleWords(r) {
  if (r.rule === "count" && r.declinations !== null) return `${r.declinations} admitted insurer${r.declinations === 1 ? "" : "s"}${r.varies ? " (varies)" : ""}`;
  return `${RULE_WORDS[r.rule]}${r.varies ? " (varies)" : ""}`;
}
var EXPORT_WORDS = { yes: "Yes", no: "No", "not-stated": "Not stated" };
var dsExportWords = (r) => r.exportText ? `${EXPORT_WORDS[r.exportList]}: ${r.exportText}` : EXPORT_WORDS[r.exportList];
var DS_STANDING_WORDS = {
  below: "Fewer than the number named",
  "at-or-above": "At or above the number named",
  "no-number": "A search, no number named",
  "no-search": "No search named",
  "not-covered": "State not covered"
};
function dsStandingText(p) {
  if (p.standing === "below") return `${p.onFile} on file, ${p.fewer} fewer than the ${p.named} the source names`;
  if (p.standing === "at-or-above") return `${p.onFile} on file; the source names ${p.named}`;
  if (p.standing === "no-number") return `${p.onFile} on file; the source names a search but no number`;
  if (p.standing === "no-search") return `${p.onFile} on file; the source names no search`;
  return `${p.onFile} on file; this state was not read for the table, so no number is given`;
}
var DS_CSV_HEADERS = ["Line", "State", "Code", "Reference", "Declinations on file", "Insurers the source names", "Standing", "Fewer than named", "Rule (our words)", "Export list", "Citation", "Source", "Read on"];
function dsCsvRows(r) {
  const rows = [[...DS_CSV_HEADERS]];
  for (const p of r.placements) {
    rows.push([p.line, p.name, p.code, p.label, p.onFile, p.named ?? "", DS_STANDING_WORDS[p.standing], p.fewer, p.row?.ruleText ?? "", p.row ? dsExportWords(p.row) : "", p.row?.citation ?? "", p.row?.sourceUrl ?? "", p.row?.checkedOn ?? ""]);
  }
  for (const x of r.rejected) rows.push([x.line, "", "", "", "", "", `Set aside: ${x.reason}`, "", "", "", "", "", ""]);
  return rows;
}
function dsFindings(table = DILIGENT_SEARCH) {
  const P = `${table.id}-findings`;
  const checks = new CheckList();
  const findings = [];
  const members = Array.isArray(table.members) ? table.members : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const gaps = Array.isArray(table.notCovered) ? table.notCovered : [];
  const names = (codes) => refNameList(codes, members);
  const n = rows.length;
  const all = members.some((m) => m.code === "DC") ? `the ${members.length - 1} states and the District of Columbia` : `the ${members.length} members`;
  findings.push({ id: `${P}-coverage`, text: n === 0 ? `Of ${all}, none has a row yet.` : gaps.length === 0 ? `Of ${all}, all ${n} have a row.` : `Of ${all}, ${n} ${n === 1 ? "has" : "have"} a row and ${gaps.length} ${gaps.length === 1 ? "is" : "are"} not yet covered; the figures below count only the ${n} with a row.` });
  let walkRows = 0;
  let walkGaps = 0;
  for (const m of members) {
    if (rows.some((r) => r.code === m.code)) walkRows += 1;
    else walkGaps += 1;
  }
  checks.equal(`${P}-coverage`, "With a row and not yet covered, counted again one by one through every member", `${walkRows} with a row, ${walkGaps} not yet covered`, `${n} with a row, ${gaps.length} not yet covered`);
  if (n === 0) return { findings, checks: checks.all };
  const counted = rows.filter((r) => r.rule === "count" && Number.isSafeInteger(r.declinations));
  const tally = refTally(counted.map((r) => ({ code: r.code, value: r.declinations })));
  if (tally.length > 0) {
    const parts = tally.map((t) => `${t.value} in ${refCount(t.codes.length, "state", "states")}${t.codes.length <= 5 ? ` (${names(t.codes)})` : ""}`);
    findings.push({ id: `${P}-numbers`, text: `Of the ${n} with a row, ${counted.length} name a number of admitted insurers to decline or be tried: ${parts.join("; ")}.` });
    const again = [];
    for (let k = 1; k <= DS_MAX_DECLINATIONS; k += 1) {
      let c = 0;
      for (const r of rows) if (r.rule === "count" && r.declinations === k) c += 1;
      if (c > 0) again.push(`${k}:${c}`);
    }
    const first = [...tally].sort((a, b) => a.value - b.value).map((t) => `${t.value}:${t.codes.length}`);
    checks.equal(`${P}-numbers`, "How many rows name each number of declinations, counted again number by number", again.join(" "), first.join(" "));
  }
  const noCount = rows.filter((r) => r.rule === "search-no-count").map((r) => r.code);
  const none = rows.filter((r) => r.rule === "none").map((r) => r.code);
  if (noCount.length + none.length > 0) {
    const bits = [noCount.length ? `${noCount.length} ask for a search with no number named${noCount.length <= 5 ? ` (${names(noCount)})` : ""}` : "", none.length ? `${none.length} name no search${none.length <= 5 ? ` (${names(none)})` : ""}` : ""].filter(Boolean);
    findings.push({ id: `${P}-other`, text: `Of the ${n}, ${bits.join(", and ")}.` });
  }
  checks.equal(`${P}-rules`, "Counted rows, rows with a search and no number, and rows with no search add up to the rows", n, counted.length + noCount.length + none.length);
  const varies = rows.filter((r) => r.varies).map((r) => r.code);
  if (varies.length > 0) findings.push({ id: `${P}-varies`, text: `In ${refCount(varies.length, "state", "states")}${varies.length <= 5 ? ` (${names(varies)})` : ""} the number differs by coverage, insured or market; each row says how.` });
  const exp = rows.filter((r) => r.exportList === "yes").map((r) => r.code);
  findings.push({ id: `${P}-export`, text: exp.length ? `${refCount(exp.length, "state names", "states name")} an export list of coverages that need no search${exp.length <= 5 ? `: ${names(exp)}` : ""}.` : "No row names an export list." });
  let expAgain = 0;
  for (const r of rows) if (r.exportList === "yes") expAgain += 1;
  checks.equal(`${P}-export`, "Rows naming an export list, counted again", expAgain, exp.length);
  return { findings, checks: checks.all };
}
var dsStateName = (code, table = DILIGENT_SEARCH) => refMemberName(table.members, code);

export {
  DILIGENT_SEARCH,
  DS_MAX_DECLINATIONS,
  dsRuleProblem,
  checkDsTable,
  DS_STANDINGS,
  DS_MAX_LINES,
  DS_MAX_ON_FILE,
  dsCheckPlacements,
  verifyDsPlacements,
  dsRuleWords,
  dsExportWords,
  DS_STANDING_WORDS,
  dsStandingText,
  DS_CSV_HEADERS,
  dsCsvRows,
  dsFindings,
  dsStateName
};
