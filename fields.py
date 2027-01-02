"""Which postings are internships, and which fields of work they belong to.

Everything that sorts, counts or emails roles uses these rules (scanner, pages, notify, weekly, match_push).
The same keys and names live in docs/majors.js (the website) and delivery/_shared/alert-rules.ts (emails
and matching). After changing FIELDS, change those too and run: python fields.py
"""
import re

# key -> (name, words for "<...> internships")
FIELDS = {
    "mechanical": ("Mechanical", "mechanical engineering"),
    "electrical": ("Electrical", "electrical engineering"),
    "aerospace": ("Aerospace", "aerospace engineering"),
    "software": ("Software", "software and computing"),
    "systems": ("Systems & test", "systems and test engineering"),
    "industrial": ("Industrial", "industrial engineering"),
    "civil": ("Civil", "civil engineering"),
    "chemical": ("Chemical", "chemical engineering"),
    "biomedical": ("Biomedical", "biomedical"),
    "nuclear": ("Nuclear", "nuclear engineering"),
    "engineering": ("General engineering", "general engineering"),
    "data": ("Data & analytics", "data and analytics"),
    "finance": ("Finance & accounting", "finance and accounting"),
    "business": ("Business & operations", "business and operations"),
    "marketing": ("Marketing & communications", "marketing and communications"),
    "sales": ("Sales & customer success", "sales and customer success"),
    "people": ("Human resources", "human resources"),
    "law": ("Law & policy", "law and policy"),
    "design": ("Design & creative", "design and creative"),
    "media": ("Media & writing", "media and writing"),
    "science": ("Science & research", "science and research"),
    "health": ("Health & medicine", "health and medicine"),
    "education": ("Education & social impact", "education and social impact"),
    "environment": ("Environment & agriculture", "environment and agriculture"),
    "hospitality": ("Hospitality, events & sports", "hospitality, events and sports"),
}
LABEL = {k: v[0] for k, v in FIELDS.items()}
NOUN = {k: v[1] for k, v in FIELDS.items()}
ENGINEERING = ("mechanical", "electrical", "aerospace", "software", "systems", "industrial", "civil", "chemical",
               "biomedical", "nuclear", "engineering")
# "other" = the title names no field ("Summer 2027 Intern"). Shown and counted, open to any major.
ANY = "other"


def is_eng(fields):
    return any(f in ENGINEERING for f in fields)


# ---------- is it an internship? ----------

SAYS_INTERN = re.compile(r"\b(?:interns?|internships?|co-?ops?|externs?|externships?)\b", re.I)
# Student jobs that are internships by another name.
_LIKE_INTERN = re.compile(r"\b(?:working student|werkstudent\w*|student (?:researcher|assistant|trainee|engineer|developer|analyst|technician|nurse|scientist)|"
                          r"summer (?:associate|analyst|fellow|fellowship|scholar|clerk|trainee|student)|(?:law|legal) clerk|"
                          r"summer 20\d\d|year in industry|"
                          r"undergraduate (?:researcher|research|fellow)|student placement|placement student|industrial placement)\b", re.I)
# Jobs about interns or students, camp and campus jobs, and unpaid volunteer posts.
_NOT_INTERN = re.compile(r"\bvolunteers?\b|\bstudent marketeer\b|\bcounselors?\b|\bchaperone|\bministry\b|\bnot an intern|"
                         r"\b(?:internship|intern|co-?op|student) (?:program )?(?:coordinator|manager|director|supervisor|advisor|recruiter)\b|"
                         r"\b(?:manager|director|recruiter|head|lead)(?:,| of| -) (?:\w+ )?(?:interns|internships|internship programs?|early careers?)\b|"
                         r"\bfood co-?op\b|\bcondos?\b", re.I)

_NEW_GRAD = re.compile(r"\bnew grad|\bgraduates?\b(?! (?:student|intern|research))|graduation|full.time|entry.level|path to hire|\bcamp(?:er)?\b|\btax staff\b", re.I)


def is_intern(title):
    if _NOT_INTERN.search(title):
        return False
    return bool(SAYS_INTERN.search(title) or _LIKE_INTERN.search(title) and not _NEW_GRAD.search(title))


# ---------- which fields? ----------

_ENG = {
    "aerospace": r"aero|propulsion|flight|gnc|guidance|structures|\bthermal|orbital|\bmissions? (?:oper|design|sys|eng|assur|analy|plan|soft)|launch (?:oper|veh|eng|sys|site)|rocket|spacecraft|satellite|avionics|turbomachinery|\bdrone\b|\buav\b|spaceops|\bcombustion\b|\baviation (?:plan|eng|oper)",
    "mechanical": r"mechanical|mechatronic|robotic|(?<!learning )design engineer|\bprint (?:process|optimi)|\bpackaging (?:co-?op|intern|eng)|manufacturing|production engineer|test engineer|\bmaterials\b(?! (?:plan|manage))|powertrain|\bmaintenance|\bmachin(?:ist|ing)|\bweld|\bmetallurg|tooling|quality (?:eng|assur|control|tech)|^quality\b|turbomachinery|naval architect|acoustic|multiphysics|vehicle dynamics|\bfluid component|\bcmms\b|\bame intern",
    "electrical": r"electrical|electronics|electronic (?:design|component|engineer|system)|\brf\b|antenna|\bpower (?:sys|elec|eng|conv|dist|del|grid|supply|market|plant|trans)|hardware|pcb|fpga|asic\b|\banalog|circuit|signal processing|semiconductor|silicon|\bcontrols\b|\bsoc (?:model|design|archit)|design verification|physical design|\bchip\b|photonic|\boptics\b|optical (?:sensing|metrology)|\blasers?\b|energy storage|\bsensors?\b|\bsolar\b|\bsi/pi\b|\btraction power\b|\bdft intern|communication networks|\b6g\b|optical packaging|\bcontrol systems\b|\bdv intern|\bchannel integration\b|\bimage quality\b",
    "software": r"software|\bdata (?:eng|sci|plat|infra|cent)|machine learning|\bml\b|\bai\b|\ba\.i\.|artificial intelligence|embedded|firmware|cyber|security operations|information security|\bsecurity (?:intern|co-?op|anal)|- security$|application security|\bit\b|front.?end|back.?end|full.?stack|devops|devsecops|\bui\b|\bmobile (?:dev|eng|app)|\b(?:ios|android)\b|reconstruction|computer (?:vision|science)|\bperception\b|state estimation|\bslam\b|\bautonomy\b|autonomous driving|\bswe\b|information (?:technology|systems)|python|\bdevelopers?\b|middleware|solutions? architect|programmer|robot learning|deep learning|reinforcement learning|\bllms?\b|computational|world model|\bcloud\b|gameplay|\bcomputing\b|technical staff|\btechnology intern|digitali[sz]ation|\binference\b|- tech$|website|\bsoc analyst\b|network (?:&|and) infrastructure|\b(?:desktop|technical|systems) support\b|\b(?:service|help) ?desk\b|\bplatform infrastructure|\bfoundation models?\b|database systems|\badas\b|\bautomated driving\b|\bdevxp\b|large model|diffusion or flow|\bperformance tools\b|\bhost tools\b|\bweb production\b|\btechnology summer intern|tech incubation|\bxr team\b",
    "civil": r"\bcivil\b(?! rights)|structural|\bconstruction|public works|hydrology|geotech|\btransportation|traffic (?:eng|plan)|\bwater (?:res|res|sys|eng|treat|qual)|wastewater|hydraul|land survey|surveying|\bsurvey (?:&|and) mapping|\bsurvey (?:tech|crew|intern)|environmental eng|\bbim\b|land/site development|land development|urban plan|landscape arch|\bhighways?\b|tunnel|environmental (?!health|&|and|polic|just)|\bsurvey,|building envelope|geomechanic|\bverkehrs(?:anlagen|planung)",
    "chemical": r"chemical|process engineer|battery|\bcells?\b (?:eng|test|design|dev|manu)|electrochem|materials science|formulation|\bmrna process|reaction prediction",
    "industrial": r"industrial eng|industrial (?:&|and)|manufacturing engineer|(?:technical|manufacturing|plant|production|space) operations|operations (?:engineer|research)|supply chain|\blean\b|production (?:engineer|planning|control)|process improvement|continuous improvement|^(?=.*\bquality\b)(?!.*(?:data|image|water|air|software))|\bautomation\b|\bautomatizaci[oó]n\b",
    "biomedical": r"biomedical|medical (?:device|eng|robot)|bioeng|bioprocess|biotech|biomech|bioinformatic|computational bio",
    "nuclear": r"nuclear|reactor|\bfusion\b|plasma phys|\bplasma\b (?:eng|sci|dia)",
    "systems": r"systems (?:eng|int|test|anal)|systems? integration|\btest\b (?:eng|intern|co-?op|tech|auto|oper)|validation|reliability|human factors|\bqa\b|\btesting\b|modeling (?:&|and) simulation|\bcalibration\b|\bmetrology\b|\bproduct (?:integrity|certification)\b|\bsafety methodolog",
}
_OTHER = {
    "data": r"\bdata\b(?! cent)|analytics|statistic|quantitative (?:res|anal|trad|dev|str)|\bquants?\b|business intelligence|\bactuar|machine learning|econometric|mathemati|insights?\b|\bbi (?:anal|dev|intern)",
    "finance": r"financ|accounting|accountant|accounts (?:payable|receivable)|controller|controllership|controlling\b|\btax\b|\baudit|treasury|invest(?:ment|or|ing)|\btrad(?:er|ing)\b|(?<!health )(?<!health and )(?<!health & )(?<!racial )(?<!social )equity(?! and| &|,? divers)|(?<!college )(?<!academic )(?<!school )(?<!course )(?<!for )\bcredit\b|\bbank(?:ing|er)?\b|wealth|\bfund\b|portfolio|underwrit|insurance|claims\b|actuar|venture capital|capital markets|asset management|\bm&a\b|mortgage|\bloan|\bemployee benefits|payroll|\bfp&a\b|\bvaluation|leasing|\bannuit|\brisk\b|real estate|quantitative (?:trad|res|anal)|\bbroker|mergers and acquisitions|estate planning|general ledger|\baccounts intern|collections analyst|\bindex analyst|\bfx\b|corporate access|\brates intern|\bventures intern|\bvc intern|consolidation analyst|housing leaders|\bmacro strateg",
    "business": r"business (?!(?:intelligence|law|journal))|\boperations?\b|\bops\b|consult(?:ing|ant)|strateg(?:y|ic|ist)|product (?:manage|owner|oper|strategy|intern|marketing|anal|dev)|project (?:manage|coord|controls|admin|intern)|program (?:manage|coord)|\bmba\b|procurement|purchasing|sourcing|\bbuyer\b|\bbuying\b|merchandis|logistics|supply chain|inventory|warehouse|administrat(?:ive|ion)|office (?:assist|manage|intern)|\bmanagement (?:trainee|intern|consult|develop)|chief of staff|executive assist|special projects|innovation manage|entrepreneur|e-?commerce|commercial (?!real)|partnerships?|category manage|franchise|corporate dev|property manage|founder|facilities|leasing|\bgovernance\b|operational|demand plann|materials? planning|spare parts planning|catalog management|\bstoreroom\b|project (?:support|deliver|advis)|knowledge management|projektabwicklung|venture development|\bprofessional services|\bimplementations? (?:intern|consult)|\bagile$|expert network|\blandman\b|^advisory\b|office of the (?:ceo|president)\b|external partner|market analysis|serviceprozess|\badmin(?:istrator)?\b",
    "marketing": r"marketing|\bpromotions? (?:intern|assist|coord)|\bsponsorships?\b|\bseo\b|\bbrand|social media|communications?(?! (?:sys|net|eng))|public relations|\bpr (?:intern|assist|&)|publicis|advertis|\bgrowth\b|content (?:creat|market|strat|intern)|influencer|\bcampaign|community (?:manage|market)|copywrit|media (?:plan|buy|relations|strategy)|public affairs|creator|marcom|\bsocial (?:coord|stud|content|intern|strat)|paid (?:social|search)|user acqui|demand gen|go.to.market|\bgtm\b|(?:corporate|external) affairs|competitive intelligence|\bprogrammatic\b|\bsocial network intern|produktvermarktung",
    "sales": r"\bsales\b|business development|\bsdr\b|\bbdr\b|account (?:exec|manage|coord|devel|intern)|customer (?:success|exp|supp|serv|solut|care|engage)|client (?:serv|success|exp|relat|engage|solu)|\bretail\b|inside sales|revenue oper|partner success|customer happiness|collector relations|member experience|national accounts|revenue enablement|aftersales|market development|\brenewals? intern|\bproduct knowledge\b",
    "people": r"human resources?|people center|\bhr(?:bp)?\b|\bhris\b|recruit|\btalent\b|people (?:oper|ops|partner|team|&|and|exp|anal|dev|intern)|learning (?:&|and) development|\bdei\b|diversity|workplace|organizational dev|compensation|employee exp|early careers?(?! intern)|total rewards|people (?:relations|practices)|, people$|training and development|trainingsmanagement|trainingskonzeption|digital learning",
    "law": r"\blegal\b|\b[12]l\b|\blaw\b|counsel|paralegal|attorney|litigation|compliance|regulatory|\bpolicy\b|government|public (?:sector|policy)|legislat|politic|advocacy|\bjustice\b|civil (?:rights|libert)|human rights|intellectual property|\bpatent|judicial|foreign|geopolit|national security|international (?:relat|affairs|devel|secur)|intelligence (?:anal|proj|intern|skill|res)|\bdefen[cs]e (?:pol|stud|str)|\bstudies\b|think tank|diplomac",
    "design": r"\b(?:ux|ui)\b|\bdesign (?:and|&) production|graphic|product design|\bdesigner\b|(?:industrial|visual|interaction|motion|fashion|interior|web|brand|exhibit|game|level|sound|textile|apparel|service|communication|costume|set|experience|creative|instructional|automotive) design|\bdesign (?:intern|co-?op|research|stud|assist|system)|creative|\bdesign$|lighting design|\bphoto\b|\bart(?:s|ist)?\b|art direct|animat|illustrat|photograph|\bvideo|(?<!thin.)\bfilm|\barchitect(?:s|ure|ural)?\b(?!.*(?:software|solution|cloud|chip|comput|soc|gpu|cpu|llm|inference|data|enterprise|system|decouple|disagg))(?<!solutions architect)(?<!solution architect)(?<!software architect)|\b3d\b|\bvfx\b|storyboard|multimedia|user (?:exp|res)|interior|exterior design|\bpassenger experience\b",
    "media": r"journalis|editorial|\beditor\b|\bnews\b|newsroom|report(?:er)\b|\bwrit(?:er|ing)\b|publishing|broadcast|\baudio.?visual|podcast|\bradio\b|\btv\b|television|\bmedia\b|\bmusic\b|\bvideo prod|post.?production|film prod|(?:content|creative|event|show|studio|tv|film|video|audio) produc|producer|entertainment|magazine|documentary|copy ?edit|translat(?!ional)|locali[sz]ation|\bscript\b|storytell|\bnbc\b|acquisitions (?:&|and) production|content planning|print production",
    "science": r"meteorolog|\bforecasting intern|\bbiolog|chemist|\bphysic(?:s|ist)|\bgeolog|geoscien|\bscientist|\bscience(?!s? commun)|\blab(?:s|oratory)?\b|research(?! (?:&|and) develop.*(?:tax))|\br&d\b|genetic|genomic|microbio|immuno|neuro|\bcell\b|protein|pharmacolog|toxicolog|astronom|quantum|oncology|discovery|analytical dev|molecular|assay|\bin vivo\b|ecolog|psycholog|sociolog|anthropolog|economi(?:cs|st)|archaeolog|\bstability (?:intern|coord)|\bscientific intern",
    "health": r"health|medical|medicine|clinical|\bnurs|pharma|patient|hospital(?!ity)|\bcare\b(?! ?ers)|therap|radiolog|dental|\bdiet|nutrition|epidemiolog|surgical|physician|rehabilit|wellness|\bemt\b|phlebotom|veterinar|behavioral|kinesiolog|athletic train|biostat|respiratory|sonograph|patholog|\bpre-?med\b|\bheor\b|\bmarket access\b|\bpayer\b",
    "education": r"educat|teach|tutor|curriculum|\bschool\b|classroom|\byouth\b|nonprofit|non-profit|\bcommunity\b|social (?:work|impact|serv|justice|policy)|philanthrop|\bgrants?\b|fundrais|^development (?:assoc|intern|assist)|\bmuseum|librar|archiv|outreach|\bchild|early learning|literacy|case manage|humanitarian|\bdonor|\bcivic|faith|instructional|major gifts|institutional giving|social responsibility|\bchurch\b|\bcamper\b|monitoring, evaluation",
    "environment": r"environment|\bgrounds ?(?:intern|crew|keep)|\bair quality|sustainab|\bclimate|\besg\b|conservation|ecolog|agricultur|agronom|\bcrop|\bfarm|\bsoil|\bwheat|\bseed\b|breeding|(?<!lake )forest|\bwildlife|natural resource|renewable|\behs\b|\bhse\b|health,? (?:&|and)? ?safety|safety (?:intern|co-?op|&|and)|\benergy (?:pol|anal|mark|trans|eff)|horticultur|\bplant (?:sci|bio|path)|\bfood sci|\bgis\b|geospatial|recycling|\blivestock|\banimal|\bmarine\b|\bocean|emissions|carbon|\bentomolog|\bseeds\b|\besh\b|\bwind analyst|\batmospheric\b|\bsite selection\b|\bresource assessment\b|\btechnical field intern",
    "hospitality": r"hospitality|\bhotel|\bculinary|\bchef\b|\bkitchen|\bfood (?:&|and) bev|\bf&b\b|\bguest|front office|\brestaurant|\btourism|\btravel\b|\bevents?\b|\bsports?\b|\bathletics\b|recreation|\bticket|\bgolf\b|\bspa\b|concierge|housekeep|\bbartend|\bbarista|\bresort|\bfitness|\bstadium|\bbox office|\bgame ?day|\bgame presentation|\barena\b|\bfan (?:exp|engage)|theme park|\bcasino|\besports|reservations|athletic development|college athlete",
}
_ENG_RE = {k: re.compile(v, re.I) for k, v in _ENG.items()}
_OTHER_RE = {k: re.compile(v, re.I) for k, v in _OTHER.items()}
# These words decide it on their own: "Sales Data Analyst Intern" is sales (and data), never software.
_OFFICE = re.compile(r"\b(?:legal|counsel|paralegal|marketing|sales|finance|financial|accounting|accountant|recruit\w*|talent|human resources|"
                     r"people (?:operations|partner)|mba|medical writ\w*|middle office|trade operations|creative|communications|public relations|"
                     r"brand|social media|investment|equity|tax|audit|treasury|business development|policy|editorial)\b", re.I)
_ENG_WORD = re.compile(r"engineer|developer|scientist|technician|programmer|robotic|hardware|software|firmware|mechanical|electrical|"
                       r"aerospace|\bcivil\b(?! rights)|chemical|nuclear|cyber", re.I)
# Said by an engineering title, but not a second field: "Business Systems Engineer", "Data Center Operations Engineer".
_KEEP_WITH_ENG = {"data", "finance", "marketing", "sales", "design", "science", "health", "environment", "law", "people"}


def tag_fields(title, usual=()):
    """The fields a posting belongs to, from its title: at most four. When the title names none ("Summer Intern"),
    the employer's `usual` fields (companies.json), else ["other"]."""
    t = title.lower().replace("’", "'")
    eng = [k for k, p in _ENG_RE.items() if p.search(t)]
    named = bool(re.search(r"\bengineer", t))
    if _OFFICE.search(t) and not _ENG_WORD.search(t):
        eng = []
    elif not eng and named:
        eng = ["engineering"]
    more = [k for k, p in _OTHER_RE.items() if p.search(t)]
    if named:  # an engineer's title: extra words describe the setting, not a second career
        more = [k for k in more if k in ("data", "sales")]
    elif eng:
        more = [k for k in more if k in _KEEP_WITH_ENG]
    return (eng + more)[:4] or list(usual) or [ANY]


def check_copies():
    """The website and the server functions keep their own copy of the field list: they must match this one."""
    import json, os
    root = os.path.dirname(os.path.abspath(__file__))
    want = LABEL
    for path in ("docs/majors.js", "delivery/_shared/alert-rules.ts"):
        src = open(os.path.join(root, path), encoding="utf-8").read()
        got = dict(re.findall(r'(\w+): "([^"]+)"', src.split("// fields:start")[1].split("// fields:end")[0]))
        assert got == want, f"{path} differs: {json.dumps({k: (want.get(k), got.get(k)) for k in {**want, **got} if want.get(k) != got.get(k)})}"
    print(f"{len(want)} fields match everywhere")


if __name__ == "__main__":
    check_copies()
