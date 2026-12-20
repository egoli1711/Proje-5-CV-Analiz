from __future__ import annotations

import re
import unicodedata


def fold_tr(text: str) -> str:
    """Lowercase and normalize Turkish characters for robust matching."""
    if not text:
        return ""
    replacements = str.maketrans(
        {
            "İ": "i",
            "I": "i",
            "ı": "i",
            "Ğ": "g",
            "ğ": "g",
            "Ü": "u",
            "ü": "u",
            "Ş": "s",
            "ş": "s",
            "Ö": "o",
            "ö": "o",
            "Ç": "c",
            "ç": "c",
            "’": "'",
            "–": "-",
            "—": "-",
        }
    )
    normalized = text.translate(replacements).lower()
    normalized = unicodedata.normalize("NFKD", normalized)
    normalized = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", normalized).strip()


# ---------------------------------------------------------------------------
# Skill & Tool Taxonomies (canonical display label -> search aliases)
# ---------------------------------------------------------------------------

TECHNICAL_SKILLS: dict[str, list[str]] = {
    # Programming & Web
    "Python": ["python"],
    "JavaScript": ["javascript", "js", "ecmascript"],
    "TypeScript": ["typescript", "ts"],
    "Java": ["java"],
    "C#": ["c#", "csharp", ".net", "dotnet", "asp.net"],
    "C++": ["c++", "cpp"],
    "Go": ["golang"],
    "Rust": ["rust"],
    "PHP": ["php", "laravel"],
    "Ruby": ["ruby", "ruby on rails"],
    "Kotlin": ["kotlin"],
    "Swift": ["swift"],
    "SQL": ["sql", "t-sql", "pl/sql", "plsql"],
    "HTML/CSS": ["html", "html5", "css", "css3", "tailwind", "tailwindcss", "scss", "sass"],
    "React": ["react", "reactjs", "react.js"],
    "Next.js": ["next.js", "nextjs"],
    "Vue.js": ["vue", "vuejs", "vue.js", "nuxt"],
    "Angular": ["angular", "angularjs"],
    "Node.js": ["node.js", "nodejs", "express.js", "nestjs"],
    "FastAPI": ["fastapi"],
    "Django": ["django"],
    "Flask": ["flask"],
    "Spring Boot": ["spring boot", "spring framework"],
    "REST API": ["rest api", "restful", "rest", "api tasarimi", "api development"],
    "GraphQL": ["graphql"],
    "Microservices": ["microservices", "mikroservis", "mikro servis"],
    "CI/CD": ["ci/cd", "cicd", "continuous integration", "continuous delivery"],
    "Unit Testing": ["pytest", "jest", "unit test", "birim testi", "tdd", "test otomasyon"],
    # Data, AI & ML
    "Machine Learning": ["machine learning", "makine ogrenmesi", "ml"],
    "Deep Learning": ["deep learning", "derin ogrenme", "neural network", "sinir aglari"],
    "Artificial Intelligence": ["artificial intelligence", "yapay zeka", "ai"],
    "NLP": ["nlp", "natural language processing", "dogal dil isleme"],
    "Computer Vision": ["computer vision", "bilgisayarli goru", "goruntu isleme", "opencv"],
    "LLM / Generative AI": ["llm", "generative ai", "uretken yapay zeka", "rag", "langchain", "prompt engineering"],
    "Data Analysis": ["data analysis", "veri analizi", "data analytics", "veri analitigi"],
    "Data Science": ["data science", "veri bilimi"],
    "Data Engineering": ["data engineering", "veri muhendisligi", "etl", "elt", "data pipeline"],
    "Statistics": ["statistics", "istatistik", "hipotez testi", "a/b test", "a/b testing", "olasılık"],
    "Pandas": ["pandas"],
    "NumPy": ["numpy"],
    "Scikit-learn": ["scikit-learn", "sklearn"],
    "TensorFlow": ["tensorflow", "keras"],
    "PyTorch": ["pytorch"],
    "XGBoost": ["xgboost", "lightgbm"],
    "Apache Spark": ["spark", "pyspark", "apache spark"],
    "Apache Airflow": ["airflow", "apache airflow"],
    "Apache Kafka": ["kafka", "apache kafka"],
    "Big Data": ["big data", "buyuk veri", "hadoop"],
    # Cloud & DevOps
    "AWS": ["aws", "amazon web services", "ec2", "s3", "lambda"],
    "Microsoft Azure": ["azure", "microsoft azure"],
    "Google Cloud (GCP)": ["gcp", "google cloud", "bigquery"],
    "Docker": ["docker", "container", "konteyner"],
    "Kubernetes": ["kubernetes", "k8s", "helm"],
    "Terraform": ["terraform", "iac", "infrastructure as code"],
    "Linux": ["linux", "ubuntu", "bash", "shell scripting"],
    "Cybersecurity": ["cybersecurity", "siber guvenlik", "siem", "owasp", "penetration testing", "sizma testi"],
    "Network Engineering": ["tcp/ip", "ag yonetimi", "network", "firewall", "vpn"],
    # Finance & Accounting
    "Financial Modeling": ["finansal modelleme", "financial modeling", "dcf", "degerleme", "valuation"],
    "Budgeting & Forecasting": ["butceleme", "budgeting", "forecasting", "finansal planlama", "fp&a"],
    "IFRS / TFRS": ["ifrs", "tfrs", "ufrs", "muhasebe standartlari"],
    "Financial Reporting": ["finansal raporlama", "financial reporting", "mali tablolar"],
    "Audit & Risk": ["ic denetim", "bagimsiz denetim", "audit", "risk yonetimi", "risk management"],
    "Cost Accounting": ["maliyet muhasebesi", "cost accounting"],
    # Marketing & Sales
    "SEO / SEM": ["seo", "sem", "google ads", "arama motoru optimizasyonu"],
    "Performance Marketing": ["performans pazarlama", "performance marketing", "meta ads", "dijital reklam"],
    "Digital Marketing": ["dijital pazarlama", "digital marketing"],
    "Content Marketing": ["icerik pazarlama", "content marketing", "copywriting"],
    "Social Media Management": ["sosyal medya", "social media"],
    "CRM Analytics": ["crm", "musteri iliskileri", "retention", "churn"],
    "B2B Sales": ["b2b", "kurumsal satis", "enterprise sales", "account management"],
    # HR & Operations & Engineering
    "Recruitment": ["ise alim", "recruitment", "talent acquisition", "yetenek kazanimi"],
    "Performance Management": ["performans yonetimi", "okr", "kpi"],
    "Payroll & Labor Law": ["bordro", "ozluk", "is hukuku", "payroll", "sgk"],
    "Supply Chain": ["tedarik zinciri", "supply chain", "lojistik", "envanter"],
    "Lean / Six Sigma": ["six sigma", "lean", "yalin uretim", "kaizen"],
    "Quality Assurance": ["kalite kontrol", "kalite guvence", "iso 9001", "qa"],
    "CAD / Mechanical Design": ["autocad", "solidworks", "catia", "cad", "cam"],
    "Electrical / Embedded": ["plc", "scada", "gomulu sistem", "embedded", "rtos", "matlab", "simulink"],
    "UI/UX Design": ["ui/ux", "ux design", "ui design", "kullanici deneyimi", "wireframe", "prototyping"],
}

SOFTWARE_TOOLS: dict[str, list[str]] = {
    "Git": ["git", "github", "gitlab", "bitbucket"],
    "PostgreSQL": ["postgresql", "postgres"],
    "MySQL": ["mysql", "mariadb"],
    "MongoDB": ["mongodb", "mongo"],
    "Redis": ["redis"],
    "Elasticsearch": ["elasticsearch", "elastic", "kibana"],
    "Power BI": ["power bi", "powerbi", "dax"],
    "Tableau": ["tableau"],
    "Looker Studio": ["looker", "looker studio", "data studio"],
    "Excel": ["excel", "microsoft excel", "pivot table", "vlookup", "power query", "makro", "vba"],
    "Google Analytics": ["google analytics", "ga4"],
    "Google Tag Manager": ["gtm", "google tag manager"],
    "Jira": ["jira"],
    "Confluence": ["confluence"],
    "Trello": ["trello", "asana", "monday.com", "notion"],
    "Figma": ["figma"],
    "Adobe Creative Cloud": ["photoshop", "illustrator", "premiere", "after effects", "indesign", "adobe xd"],
    "SAP": ["sap", "sap erp", "sap fico", "sap mm", "sap sd", "sap hr"],
    "Logo / Mikro": ["logo tiger", "logo go", "mikro", "netsis", "luca"],
    "Salesforce": ["salesforce"],
    "HubSpot": ["hubspot"],
    "Postman": ["postman", "swagger", "openapi"],
    "Jenkins": ["jenkins"],
    "GitHub Actions": ["github actions", "gitlab ci"],
    "Prometheus / Grafana": ["prometheus", "grafana", "datadog"],
    "Selenium / Playwright": ["selenium", "playwright", "cypress"],
    "Jupyter": ["jupyter", "jupyterlab", "google colab"],
    "DBeaver / SSMS": ["dbeaver", "ssms", "sql server", "mssql", "oracle db"],
    "VS Code": ["vs code", "vscode", "visual studio", "pycharm", "intellij"],
    "Supabase / Firebase": ["supabase", "firebase"],
    "Slack / Teams": ["slack", "microsoft teams"],
}

MANAGEMENT_SKILLS: dict[str, list[str]] = {
    "Proje Yönetimi": ["proje yonetimi", "project management", "pmp", "prince2"],
    "Ekip Yönetimi": ["ekip yonetimi", "team management", "team lead", "takim liderligi", "ekip liderligi"],
    "Ürün Yönetimi": ["urun yonetimi", "product management", "roadmap", "yol haritasi"],
    "Çevik Metodoloji (Agile/Scrum)": ["agile", "scrum", "kanban", "sprint", "cevik"],
    "Paydaş Yönetimi": ["paydas yonetimi", "stakeholder management"],
    "Bütçe ve Kaynak Yönetimi": ["butce yonetimi", "kaynak yonetimi", "budget management"],
    "Stratejik Planlama": ["stratejik planlama", "strategic planning", "okr"],
    "Mentorluk ve Koçluk": ["mentorluk", "mentoring", "kocluk", "coaching", "egitim verme"],
    "Süreç İyileştirme": ["surec iyilestirme", "process improvement", "operasyon yonetimi"],
    "Tedarikçi / Müşteri Yönetimi": ["tedarikci yonetimi", "vendor management", "musteri yonetimi"],
    "Kriz ve Risk Yönetimi": ["kriz yonetimi", "risk yonetimi", "incident management"],
}

SOFT_SKILLS: dict[str, list[str]] = {
    "Analitik Düşünme": ["analitik dusunme", "analytical", "analitik"],
    "Problem Çözme": ["problem cozme", "problem solving", "cozum odakli"],
    "Etkili İletişim": ["iletisim", "communication", "sunum", "presentation", "sozlu ve yazili"],
    "Takım Çalışması": ["takim calismasi", "ekip calismasi", "teamwork", "is birligi", "collaboration"],
    "Liderlik": ["liderlik", "leadership"],
    "Zaman Yönetimi": ["zaman yonetimi", "time management", "onceliklendirme"],
    "Uyum Yeteneği / Esneklik": ["uyum", "esneklik", "adaptability", "hizli ogrenme", "ogrenmeye acik"],
    "Detay Odaklılık": ["detay odakli", "dikkatli", "attention to detail", "titiz"],
    "Müzakere ve İkna": ["muzakere", "ikna", "negotiation"],
    "Yaratıcılık ve İnovasyon": ["yaraticilik", "inovasyon", "innovation", "creative"],
    "Stres Yönetimi": ["stres yonetimi", "stress management"],
    "Sorumluluk Bilinci": ["sorumluluk", "ownership", "inisiyatif"],
    "Eleştirel Düşünme": ["elestirel dusunme", "critical thinking"],
}

# Canonical synonym map for skill comparison (folded alias -> canonical key)
SKILL_SYNONYM_TO_CANONICAL: dict[str, str] = {}
for _tax in (TECHNICAL_SKILLS, SOFTWARE_TOOLS, MANAGEMENT_SKILLS, SOFT_SKILLS):
    for _canon, _aliases in _tax.items():
        SKILL_SYNONYM_TO_CANONICAL[fold_tr(_canon)] = _canon
        for _alias in _aliases:
            SKILL_SYNONYM_TO_CANONICAL[fold_tr(_alias)] = _canon

# Extra market shorthand synonyms
SKILL_SYNONYM_TO_CANONICAL.update(
    {
        "machine learning": "Machine Learning",
        "makine ogrenmesi": "Machine Learning",
        "ml": "Machine Learning",
        "yapay zeka": "Artificial Intelligence",
        "ai": "Artificial Intelligence",
        "js": "JavaScript",
        "ts": "TypeScript",
        "postgres": "PostgreSQL",
        "k8s": "Kubernetes",
        "powerbi": "Power BI",
        "scikit learn": "Scikit-learn",
        "sklearn": "Scikit-learn",
        "node": "Node.js",
        "nodejs": "Node.js",
        "reactjs": "React",
        "nextjs": "Next.js",
        "vuejs": "Vue.js",
        "ci cd": "CI/CD",
        "rest": "REST API",
        "restful api": "REST API",
        "gen ai": "LLM / Generative AI",
        "genai": "LLM / Generative AI",
        "amazon web services": "AWS",
        "gcp": "Google Cloud (GCP)",
        "google cloud": "Google Cloud (GCP)",
        "azure": "Microsoft Azure",
        "golang": "Go",
        "cpp": "C++",
        "csharp": "C#",
        "dotnet": "C#",
        "ab testing": "Statistics",
        "a/b testing": "Statistics",
        "veri analizi": "Data Analysis",
        "veri bilimi": "Data Science",
        "veri muhendisligi": "Data Engineering",
        "derin ogrenme": "Deep Learning",
        "dogal dil isleme": "NLP",
        "bilgisayarli goru": "Computer Vision",
    }
)


def canonicalize_skill(skill: str) -> str:
    """Map a skill string or alias to its canonical label."""
    folded = fold_tr(skill)
    if folded in SKILL_SYNONYM_TO_CANONICAL:
        return SKILL_SYNONYM_TO_CANONICAL[folded]
    # Remove punctuation variants like dots/hyphens
    compact = re.sub(r"[^a-z0-9+#/ ]+", "", folded).strip()
    if compact in SKILL_SYNONYM_TO_CANONICAL:
        return SKILL_SYNONYM_TO_CANONICAL[compact]
    return skill.strip()


def match_skills_in_text(text: str, taxonomy: dict[str, list[str]]) -> list[str]:
    """Find canonical skill labels mentioned in free text using safe boundaries."""
    folded = f" {fold_tr(text)} "
    found: list[str] = []
    for canonical, aliases in taxonomy.items():
        for alias in aliases:
            a = fold_tr(alias)
            if not a:
                continue
            # Special handling for very short tokens (c#, c++, ai, ml, js, ts, go, qa, okr)
            if a in {"c#", "c++", ".net"}:
                pattern = r"(?<![a-z0-9])" + re.escape(a) + r"(?![a-z0-9])"
            elif len(a) <= 2:
                # Require uppercase or clear token delimiter for ultra-short aliases like AI/ML/JS/TS/QA
                pattern = r"(?<![a-z0-9])" + re.escape(a) + r"(?![a-z0-9])"
                if a == "js" or a == "ts" or a == "ai" or a == "ml" or a == "qa":
                    # Check original text for word-bounded case-insensitive match avoiding Turkish words
                    orig_pat = r"(?<![A-Za-zÇĞİÖŞÜçğıöşü0-9])" + re.escape(alias) + r"(?![A-Za-zÇĞİÖŞÜçğıöşü0-9])"
                    if not re.search(orig_pat, text, flags=re.IGNORECASE):
                        continue
                    # Extra guard: 'ai' inside unrelated tokens already prevented by lookaround
            elif a == "java":
                pattern = r"(?<![a-z0-9])java(?![a-z0-9])"
            elif a == "rest":
                orig_pat = r"(?<![A-Za-z])REST(?![A-Za-z])"
                if re.search(orig_pat, text):
                    found.append(canonical)
                    break
                continue
            else:
                pattern = r"(?<![a-z0-9])" + re.escape(a) + r"(?![a-z0-9])"
            if re.search(pattern, folded):
                found.append(canonical)
                break
    return found


# Turkish -> English profession query alias mapping for global public job APIs
PROFESSION_ALIASES_TR_EN: list[tuple[list[str], str, str]] = [
    (["veri bilimci", "veri bilimi", "data scientist"], "data scientist", "Data Science"),
    (["veri analisti", "is zekasi", "bi analisti", "data analyst"], "data analyst", "Data"),
    (["veri muhendisi", "data engineer"], "data engineer", "Data Engineering"),
    (["yapay zeka", "makine ogrenmesi", "ml engineer", "ai engineer"], "machine learning engineer", "Data Science"),
    (["yazilim gelistirici", "yazilim muhendisi", "software developer", "software engineer"], "software engineer", "Software Engineering"),
    (["backend", "arka uc"], "backend developer", "Software Engineering"),
    (["frontend", "on yuz", "arayuz gelistirici"], "frontend developer", "Software Engineering"),
    (["full stack", "fullstack"], "full stack developer", "Software Engineering"),
    (["mobil gelistirici", "android", "ios", "flutter", "mobile developer"], "mobile developer", "Software Engineering"),
    (["devops", "sre", "bulut muhendisi", "cloud engineer"], "devops engineer", "IT"),
    (["siber guvenlik", "guvenlik uzmani", "cybersecurity"], "security engineer", "IT"),
    (["test uzmani", "qa engineer", "otomasyon test"], "qa engineer", "Software Engineering"),
    (["urun yoneticisi", "product manager"], "product manager", "Product Management"),
    (["proje yoneticisi", "project manager"], "project manager", "Project Management"),
    (["is analisti", "business analyst"], "business analyst", "Business"),
    (["ui/ux", "ux designer", "ui designer", "urun tasarimcisi", "grafik tasarim"], "product designer", "Design"),
    (["dijital pazarlama", "pazarlama uzmani", "marketing"], "digital marketing", "Marketing"),
    (["satis uzmani", "satis muduru", "account executive", "sales"], "sales", "Sales"),
    (["finans", "mali isler", "muhasebe", "denetci", "financial analyst"], "financial analyst", "Accounting and Finance"),
    (["insan kaynaklari", "ise alim", "hr specialist", "recruiter"], "human resources", "Human Resources"),
    (["musteri basari", "musteri iliskileri", "customer success"], "customer success", "Account Management"),
    (["operasyon", "tedarik zinciri", "lojistik", "operations"], "operations manager", "Operations"),
    (["makine muhendisi", "mechanical engineer"], "mechanical engineer", "Engineering"),
    (["elektrik", "elektronik", "gomulu", "embedded engineer"], "electrical engineer", "Engineering"),
    (["endustri muhendisi", "industrial engineer"], "industrial engineer", "Engineering"),
]


def translate_profession_query(query: str) -> tuple[str, str]:
    """Return (english_search_term, themuse_category) for a Turkish or English job title."""
    folded = fold_tr(query)
    for keywords, eng_query, muse_cat in PROFESSION_ALIASES_TR_EN:
        if any(k in folded for k in keywords):
            return eng_query, muse_cat
    return query.strip(), "Software Engineering"
