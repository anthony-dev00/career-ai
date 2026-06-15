from typing import Optional
import datetime
import decimal
import enum

from sqlalchemy import ARRAY, Boolean, DateTime, Double, Enum, ForeignKeyConstraint, Index, Integer, LargeBinary, Numeric, PrimaryKeyConstraint, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, TIMESTAMP
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

class Base(DeclarativeBase):
    pass


class Actortype(str, enum.Enum):
    USER = 'USER'
    ORG_ADMIN = 'ORG_ADMIN'
    SYSTEM_ADMIN = 'SYSTEM_ADMIN'
    SCIM = 'SCIM'
    SYSTEM = 'SYSTEM'


class Adminrole(str, enum.Enum):
    OWNER = 'OWNER'
    ADMIN = 'ADMIN'
    CONTENT_MANAGER = 'CONTENT_MANAGER'
    ACCOUNT_MANAGER = 'ACCOUNT_MANAGER'
    SUPPORT = 'SUPPORT'


class Adminsimulationgenerationbatchstatus(str, enum.Enum):
    QUEUED = 'queued'
    RUNNING = 'running'
    COMPLETED = 'completed'
    FAILED = 'failed'
    PARTIAL = 'partial'


class Adminsimulationgenerationitemstatus(str, enum.Enum):
    QUEUED = 'queued'
    RUNNING = 'running'
    COMPLETED = 'completed'
    FAILED = 'failed'
    DEGRADED = 'degraded'


class Adminworksimulationvisibilitymode(str, enum.Enum):
    ALL_ORGS = 'all_orgs'
    SELECTED_ORGS = 'selected_orgs'


class AlertSeverity(str, enum.Enum):
    INFO = 'INFO'
    WARNING = 'WARNING'
    CRITICAL = 'CRITICAL'


class AlertStatus(str, enum.Enum):
    ACTIVE = 'ACTIVE'
    DISMISSED = 'DISMISSED'
    RESOLVED = 'RESOLVED'


class AlertType(str, enum.Enum):
    POOL_THRESHOLD = 'POOL_THRESHOLD'
    USER_ANOMALY = 'USER_ANOMALY'
    CONTRACT_EXPIRY = 'CONTRACT_EXPIRY'
    BURN_RATE = 'BURN_RATE'
    POOL_EXHAUSTED = 'POOL_EXHAUSTED'


class Billingmodel(str, enum.Enum):
    INDIVIDUAL = 'INDIVIDUAL'
    POOLED = 'POOLED'


class Branchstatus(str, enum.Enum):
    OPEN = 'OPEN'
    MERGED = 'MERGED'
    ABANDONED = 'ABANDONED'


class Credittransactiontype(str, enum.Enum):
    CREDIT = 'CREDIT'
    DEBIT = 'DEBIT'
    ADJUST = 'ADJUST'
    REFUND = 'REFUND'
    TOP_UP = 'TOP_UP'


class Curriculummodeltype(str, enum.Enum):
    FOUR_WEEK = 'FOUR_WEEK'
    SIX_WEEK = 'SIX_WEEK'
    NINE_WEEK = 'NINE_WEEK'
    FIFTY_TWO_WEEK = 'FIFTY_TWO_WEEK'
    ONE_SEMESTER = 'ONE_SEMESTER'
    TWO_SEMESTER = 'TWO_SEMESTER'


class Curriculumprogressstatus(str, enum.Enum):
    NOT_STARTED = 'NOT_STARTED'
    IN_PROGRESS = 'IN_PROGRESS'
    COMPLETED = 'COMPLETED'


class Curriculumtooltype(str, enum.Enum):
    NONE = 'NONE'
    CV_ANALYSIS = 'CV_ANALYSIS'
    AI_INTERVIEW = 'AI_INTERVIEW'
    SPEECH_COACH = 'SPEECH_COACH'
    WORK_SIMULATION = 'WORK_SIMULATION'
    ALL = 'ALL'
    CV_BUILDER = 'CV_BUILDER'


class Docscope(str, enum.Enum):
    MASTER = 'MASTER'
    ORG = 'ORG'
    CLASS = 'CLASS'


class Domainstatus(str, enum.Enum):
    PENDING = 'PENDING'
    VERIFIED = 'VERIFIED'
    FAILED = 'FAILED'
    EXPIRED = 'EXPIRED'


class Interactionturnscorestatus(str, enum.Enum):
    QUEUED = 'queued'
    RUNNING = 'running'
    COMPLETED = 'completed'
    FAILED = 'failed'


class Interviewrole(str, enum.Enum):
    USER = 'user'
    AI = 'ai'
    SYSTEM = 'system'


class Interviewstatus(str, enum.Enum):
    CREATED = 'created'
    ACTIVE = 'active'
    COMPLETED = 'completed'
    ERRORED = 'errored'


class Mappingoperator(str, enum.Enum):
    EQUALS = 'EQUALS'
    CONTAINS = 'CONTAINS'
    STARTS_WITH = 'STARTS_WITH'
    REGEX = 'REGEX'


class NotificationType(str, enum.Enum):
    ANNOUNCEMENT = 'ANNOUNCEMENT'
    QUIZ_SCORED = 'QUIZ_SCORED'
    TEST_SCORED = 'TEST_SCORED'
    LESSON_COMPLETED = 'LESSON_COMPLETED'
    DUE_DATE_APPROACHING = 'DUE_DATE_APPROACHING'
    OVERDUE = 'OVERDUE'
    STUDENT_ENROLLED = 'STUDENT_ENROLLED'
    MEMBER_INVITED = 'MEMBER_INVITED'
    PEER_REVIEW_FEEDBACK_RECEIVED = 'PEER_REVIEW_FEEDBACK_RECEIVED'
    ALL_REVIEWS_COMPLETED = 'ALL_REVIEWS_COMPLETED'


class Organizationmemberrole(str, enum.Enum):
    STUDENT = 'STUDENT'
    TEACHER = 'TEACHER'
    ORG_ADMIN = 'ORG_ADMIN'


class Organizationmemberstatus(str, enum.Enum):
    ACTIVE = 'ACTIVE'
    INVITED = 'INVITED'
    REMOVED = 'REMOVED'


class Overdraftpolicy(str, enum.Enum):
    SOFT = 'SOFT'
    HARD = 'HARD'


class Portfolioitemtype(str, enum.Enum):
    JOURNAL_ENTRY = 'JOURNAL_ENTRY'
    CAREER_PLAN = 'CAREER_PLAN'
    CV_DRAFT = 'CV_DRAFT'
    SPEECH_RECORDING = 'SPEECH_RECORDING'
    INTERVIEW_TRANSCRIPT = 'INTERVIEW_TRANSCRIPT'
    SIMULATION_DEBRIEF = 'SIMULATION_DEBRIEF'
    SELF_ASSESSMENT = 'SELF_ASSESSMENT'
    CUSTOM = 'CUSTOM'


class Provisioningmode(str, enum.Enum):
    AUTO_PROVISION = 'AUTO_PROVISION'
    INVITE_REQUIRED = 'INVITE_REQUIRED'


class Provisionsource(str, enum.Enum):
    MANUAL = 'MANUAL'
    INVITE = 'INVITE'
    SSO_AUTO = 'SSO_AUTO'
    SCIM = 'SCIM'
    CLEVER = 'CLEVER'
    CLASSLINK = 'CLASSLINK'


class Readymadeworksimulationstatus(str, enum.Enum):
    ACTIVE = 'active'
    ARCHIVED = 'archived'


class Simulationchoicestagemode(str, enum.Enum):
    SINGLE = 'single'
    MULTI = 'multi'


class Simulationjobphase(str, enum.Enum):
    IDLE = 'idle'
    SESSION = 'session'
    TASKS = 'tasks'
    SCENES = 'scenes'
    COMPLETED = 'completed'
    ERROR = 'error'


class Simulationjobstatus(str, enum.Enum):
    IDLE = 'idle'
    RUNNING = 'running'
    COMPLETED = 'completed'
    ERROR = 'error'


class Simulationownershipscope(str, enum.Enum):
    GLOBAL = 'global'
    TENANT = 'tenant'


class Simulationscenescorestatus(str, enum.Enum):
    PENDING = 'pending'
    RUNNING = 'running'
    COMPLETED = 'completed'
    FAILED = 'failed'


class Simulationscenetype(str, enum.Enum):
    CHOICE = 'choice'
    CLASSIFY = 'classify'
    INTERACTION = 'interaction'
    DESCRIPTION = 'description'


class Simulationvisibilityscope(str, enum.Enum):
    GLOBAL = 'global'
    TENANT = 'tenant'
    INDIVIDUAL = 'individual'


class Simulationworkflowresourcetype(str, enum.Enum):
    SESSION = 'session'
    READY_MADE_TEMPLATE = 'ready_made_template'
    GENERATION_JOB = 'generation_job'


class Ssoauditevent(str, enum.Enum):
    SSO_CONFIG_CREATED = 'SSO_CONFIG_CREATED'
    SSO_CONFIG_UPDATED = 'SSO_CONFIG_UPDATED'
    SSO_CONFIG_ENABLED = 'SSO_CONFIG_ENABLED'
    SSO_CONFIG_DISABLED = 'SSO_CONFIG_DISABLED'
    DOMAIN_VERIFICATION_INITIATED = 'DOMAIN_VERIFICATION_INITIATED'
    DOMAIN_VERIFIED = 'DOMAIN_VERIFIED'
    DOMAIN_VERIFICATION_FAILED = 'DOMAIN_VERIFICATION_FAILED'
    DOMAIN_REMOVED = 'DOMAIN_REMOVED'
    CERT_UPLOADED = 'CERT_UPLOADED'
    CERT_ROTATED = 'CERT_ROTATED'
    CERT_EXPIRED_WARNING = 'CERT_EXPIRED_WARNING'
    CERT_AUTO_ROTATED = 'CERT_AUTO_ROTATED'
    SSO_LOGIN_SUCCESS = 'SSO_LOGIN_SUCCESS'
    SSO_LOGIN_FAILED = 'SSO_LOGIN_FAILED'
    SSO_LOGOUT = 'SSO_LOGOUT'
    PASSWORD_LOGIN_BLOCKED = 'PASSWORD_LOGIN_BLOCKED'
    BREAK_GLASS_ACTIVATED = 'BREAK_GLASS_ACTIVATED'
    BREAK_GLASS_DEACTIVATED = 'BREAK_GLASS_DEACTIVATED'
    IDENTITY_LINKED = 'IDENTITY_LINKED'
    IDENTITY_UNLINKED = 'IDENTITY_UNLINKED'
    ACCOUNT_MIGRATED = 'ACCOUNT_MIGRATED'
    USER_AUTO_PROVISIONED = 'USER_AUTO_PROVISIONED'
    USER_DEPROVISIONED = 'USER_DEPROVISIONED'
    ROLE_MAPPED_FROM_IDP = 'ROLE_MAPPED_FROM_IDP'
    ROLE_MANUALLY_OVERRIDDEN = 'ROLE_MANUALLY_OVERRIDDEN'
    SCIM_USER_CREATED = 'SCIM_USER_CREATED'
    SCIM_USER_UPDATED = 'SCIM_USER_UPDATED'
    SCIM_USER_DEACTIVATED = 'SCIM_USER_DEACTIVATED'
    SCIM_GROUP_CREATED = 'SCIM_GROUP_CREATED'
    SCIM_GROUP_UPDATED = 'SCIM_GROUP_UPDATED'
    SCIM_GROUP_DELETED = 'SCIM_GROUP_DELETED'
    SCIM_SYNC_COMPLETED = 'SCIM_SYNC_COMPLETED'
    TOKEN_REVOKED = 'TOKEN_REVOKED'
    TOKEN_REUSE_DETECTED = 'TOKEN_REUSE_DETECTED'
    REFRESH_TOKEN_ROTATED = 'REFRESH_TOKEN_ROTATED'
    CERT_EXPIRING_SOON = 'CERT_EXPIRING_SOON'
    BACKCHANNEL_LOGOUT_RECEIVED = 'BACKCHANNEL_LOGOUT_RECEIVED'
    BACKCHANNEL_LOGOUT_PROCESSED = 'BACKCHANNEL_LOGOUT_PROCESSED'
    BACKCHANNEL_LOGOUT_FAILED = 'BACKCHANNEL_LOGOUT_FAILED'
    EMAIL_RECONCILIATION_SUCCESS = 'EMAIL_RECONCILIATION_SUCCESS'
    EMAIL_RECONCILIATION_COLLISION = 'EMAIL_RECONCILIATION_COLLISION'
    AUDIT_REPORT_GENERATED = 'AUDIT_REPORT_GENERATED'
    AUDIT_REPORT_EXPORTED = 'AUDIT_REPORT_EXPORTED'
    AUTH_LOGIN_SUCCESS = 'AUTH_LOGIN_SUCCESS'
    AUTH_LOGIN_FAILED = 'AUTH_LOGIN_FAILED'
    AUTH_SIGNUP_SUCCESS = 'AUTH_SIGNUP_SUCCESS'
    AUTH_LOGOUT_SUCCESS = 'AUTH_LOGOUT_SUCCESS'
    BREAK_GLASS_USED = 'BREAK_GLASS_USED'
    AUTH_REFRESH_SUCCESS = 'AUTH_REFRESH_SUCCESS'
    AUTH_REFRESH_FAILED = 'AUTH_REFRESH_FAILED'
    AUTH_PASSWORD_RESET_REQUESTED = 'AUTH_PASSWORD_RESET_REQUESTED'
    AUTH_PASSWORD_RESET_COMPLETED = 'AUTH_PASSWORD_RESET_COMPLETED'
    AUTH_PASSWORD_RESET_SSO_BLOCKED = 'AUTH_PASSWORD_RESET_SSO_BLOCKED'
    AUTH_LOGIN_SSO_REQUIRED_REJECTED = 'AUTH_LOGIN_SSO_REQUIRED_REJECTED'
    EMAIL_VERIFIED = 'EMAIL_VERIFIED'
    SSO_CONFIG_DELETED = 'SSO_CONFIG_DELETED'
    SSO_TEST_CONNECTION = 'SSO_TEST_CONNECTION'
    SSO_DOMAIN_ADDED = 'SSO_DOMAIN_ADDED'
    SSO_DOMAIN_VERIFIED = 'SSO_DOMAIN_VERIFIED'
    SSO_DOMAIN_REMOVED = 'SSO_DOMAIN_REMOVED'
    SSO_CERT_EXPIRY_WARNING = 'SSO_CERT_EXPIRY_WARNING'
    SSO_CERT_ROTATED = 'SSO_CERT_ROTATED'
    EMAIL_RECONCILED = 'EMAIL_RECONCILED'
    SCIM_TOKEN_CREATED = 'SCIM_TOKEN_CREATED'
    SCIM_TOKEN_ROTATED = 'SCIM_TOKEN_ROTATED'
    SCIM_TOKEN_REVOKED = 'SCIM_TOKEN_REVOKED'
    ROLE_MAPPED_MANUALLY_OVERRIDDEN = 'ROLE_MAPPED_MANUALLY_OVERRIDDEN'
    MEMBER_INVITED = 'MEMBER_INVITED'
    MEMBER_INVITE_REVOKED = 'MEMBER_INVITE_REVOKED'
    MEMBER_INVITE_ACCEPTED = 'MEMBER_INVITE_ACCEPTED'
    MEMBER_ROLE_CHANGED = 'MEMBER_ROLE_CHANGED'
    MEMBER_REMOVED = 'MEMBER_REMOVED'
    MEMBER_BANNED = 'MEMBER_BANNED'
    MEMBER_UNBANNED = 'MEMBER_UNBANNED'
    MEMBER_PROMOTED = 'MEMBER_PROMOTED'
    MEMBER_DEMOTED = 'MEMBER_DEMOTED'
    CLASS_CREATED = 'CLASS_CREATED'
    CLASS_UPDATED = 'CLASS_UPDATED'
    CLASS_ARCHIVED = 'CLASS_ARCHIVED'
    CLASS_TEACHER_ASSIGNED = 'CLASS_TEACHER_ASSIGNED'
    STUDENT_ENROLLED = 'STUDENT_ENROLLED'
    STUDENT_UNENROLLED = 'STUDENT_UNENROLLED'
    STUDENT_ENROLLED_BULK = 'STUDENT_ENROLLED_BULK'
    JOIN_CODE_GENERATED = 'JOIN_CODE_GENERATED'
    JOIN_CODE_REVOKED = 'JOIN_CODE_REVOKED'
    CURRICULUM_PUBLISHED = 'CURRICULUM_PUBLISHED'
    SETTINGS_UPDATED = 'SETTINGS_UPDATED'
    SUBSCRIPTION_CHANGED = 'SUBSCRIPTION_CHANGED'
    TENANT_CREATED = 'TENANT_CREATED'
    TENANT_UPDATED = 'TENANT_UPDATED'
    TENANT_SUSPENDED = 'TENANT_SUSPENDED'
    TENANT_UPDATED_BY_PLATFORM = 'TENANT_UPDATED_BY_PLATFORM'
    MEMBER_CAP_UPDATED = 'MEMBER_CAP_UPDATED'
    CONTRACT_RENEWED = 'CONTRACT_RENEWED'
    ADMIN_INVITE_CREATED = 'ADMIN_INVITE_CREATED'
    ADMIN_INVITE_REVOKED = 'ADMIN_INVITE_REVOKED'
    ADMIN_INVITE_ACCEPTED = 'ADMIN_INVITE_ACCEPTED'
    ADMIN_ROLE_CHANGED = 'ADMIN_ROLE_CHANGED'
    ADMIN_STATUS_CHANGED = 'ADMIN_STATUS_CHANGED'
    ORG_AUDIT_VIEWED = 'ORG_AUDIT_VIEWED'
    ORG_AUDIT_VIEWED_BY_PLATFORM = 'ORG_AUDIT_VIEWED_BY_PLATFORM'
    SSO_DOMAIN_VERIFICATION_FAILED = 'SSO_DOMAIN_VERIFICATION_FAILED'
    POOL_CONFIG_UPDATED = 'POOL_CONFIG_UPDATED'
    MEMBER_IDD_CHANGED = 'MEMBER_IDD_CHANGED'


class Ssoprotocol(str, enum.Enum):
    OIDC = 'OIDC'
    SAML = 'SAML'


class Ssoprovider(str, enum.Enum):
    GOOGLE_OIDC = 'GOOGLE_OIDC'
    MICROSOFT_OIDC = 'MICROSOFT_OIDC'
    OKTA_OIDC = 'OKTA_OIDC'
    GENERIC_SAML = 'GENERIC_SAML'
    CLEVER = 'CLEVER'
    CLASSLINK = 'CLASSLINK'


class Toolsessionstatus(str, enum.Enum):
    LAUNCHED = 'LAUNCHED'
    IN_PROGRESS = 'IN_PROGRESS'
    COMPLETED = 'COMPLETED'
    ABANDONED = 'ABANDONED'


class Updatekind(str, enum.Enum):
    HUMAN = 'HUMAN'
    AI_INLINE = 'AI_INLINE'
    AI_ELEMENT = 'AI_ELEMENT'
    AI_WHOLESALE = 'AI_WHOLESALE'
    SYSTEM = 'SYSTEM'


class Userstatus(str, enum.Enum):
    ACTIVE = 'ACTIVE'
    DECOMMISSIONED = 'DECOMMISSIONED'


class PrismaMigrations(Base):
    __tablename__ = '_prisma_migrations'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='_prisma_migrations_pkey'),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    checksum: Mapped[str] = mapped_column(String(64), nullable=False)
    migration_name: Mapped[str] = mapped_column(String(255), nullable=False)
    started_at: Mapped[datetime.datetime] = mapped_column(DateTime(True), nullable=False, server_default=text('now()'))
    applied_steps_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    finished_at: Mapped[Optional[datetime.datetime]] = mapped_column(DateTime(True))
    logs: Mapped[Optional[str]] = mapped_column(Text)
    rolled_back_at: Mapped[Optional[datetime.datetime]] = mapped_column(DateTime(True))


class Accounts(Base):
    __tablename__ = 'accounts'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='accounts_pkey'),
        Index('accounts_provider_id_account_id_key', 'provider_id', 'account_id', unique=True),
        Index('accounts_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    account_id: Mapped[str] = mapped_column(Text, nullable=False)
    provider_id: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    access_token: Mapped[Optional[str]] = mapped_column(Text)
    refresh_token: Mapped[Optional[str]] = mapped_column(Text)
    id_token: Mapped[Optional[str]] = mapped_column(Text)
    access_token_expires_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    refresh_token_expires_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    scope: Mapped[Optional[str]] = mapped_column(Text)
    password: Mapped[Optional[str]] = mapped_column(Text)


class CareerData(Base):
    __tablename__ = 'career_data'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='career_data_pkey'),
        Index('career_data_cluster_idx', 'cluster'),
        Index('career_data_onet_code_key', 'onet_code', unique=True),
        Index('career_data_title_idx', 'title')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    cluster: Mapped[str] = mapped_column(Text, nullable=False)
    last_synced_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    onet_code: Mapped[Optional[str]] = mapped_column(Text)
    bls_code: Mapped[Optional[str]] = mapped_column(Text)
    median_salary: Mapped[Optional[int]] = mapped_column(Integer)
    salary_range: Mapped[Optional[dict]] = mapped_column(JSONB)
    growth_outlook: Mapped[Optional[str]] = mapped_column(Text)
    growth_percent: Mapped[Optional[float]] = mapped_column(Double(53))
    education_typical: Mapped[Optional[str]] = mapped_column(Text)
    education_requirements: Mapped[Optional[dict]] = mapped_column(JSONB)
    key_skills: Mapped[Optional[list[str]]] = mapped_column(ARRAY(Text()))
    day_in_the_life: Mapped[Optional[str]] = mapped_column(Text)
    texas_specific: Mapped[Optional[dict]] = mapped_column(JSONB)
    education_dist: Mapped[Optional[dict]] = mapped_column(JSONB)
    employment: Mapped[Optional[int]] = mapped_column(Integer)
    skill_importance: Mapped[Optional[dict]] = mapped_column(JSONB)


class CostEvents(Base):
    __tablename__ = 'cost_events'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_pkey'),
        Index('cost_events_occurred_at_idx', 'occurred_at'),
        Index('cost_events_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202605(Base):
    __tablename__ = 'cost_events_2026_05'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2026_05_pkey'),
        Index('cost_events_2026_05_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2026_05_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2026_05_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2026_05_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2026_05_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2026_05_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2026_05_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202606(Base):
    __tablename__ = 'cost_events_2026_06'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2026_06_pkey'),
        Index('cost_events_2026_06_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2026_06_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2026_06_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2026_06_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2026_06_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2026_06_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2026_06_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202607(Base):
    __tablename__ = 'cost_events_2026_07'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2026_07_pkey'),
        Index('cost_events_2026_07_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2026_07_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2026_07_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2026_07_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2026_07_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2026_07_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2026_07_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202608(Base):
    __tablename__ = 'cost_events_2026_08'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2026_08_pkey'),
        Index('cost_events_2026_08_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2026_08_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2026_08_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2026_08_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2026_08_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2026_08_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2026_08_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202609(Base):
    __tablename__ = 'cost_events_2026_09'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2026_09_pkey'),
        Index('cost_events_2026_09_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2026_09_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2026_09_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2026_09_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2026_09_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2026_09_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2026_09_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202610(Base):
    __tablename__ = 'cost_events_2026_10'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2026_10_pkey'),
        Index('cost_events_2026_10_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2026_10_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2026_10_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2026_10_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2026_10_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2026_10_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2026_10_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202611(Base):
    __tablename__ = 'cost_events_2026_11'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2026_11_pkey'),
        Index('cost_events_2026_11_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2026_11_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2026_11_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2026_11_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2026_11_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2026_11_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2026_11_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202612(Base):
    __tablename__ = 'cost_events_2026_12'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2026_12_pkey'),
        Index('cost_events_2026_12_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2026_12_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2026_12_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2026_12_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2026_12_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2026_12_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2026_12_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202701(Base):
    __tablename__ = 'cost_events_2027_01'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_01_pkey'),
        Index('cost_events_2027_01_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_01_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_01_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_01_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_01_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_01_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_01_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202702(Base):
    __tablename__ = 'cost_events_2027_02'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_02_pkey'),
        Index('cost_events_2027_02_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_02_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_02_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_02_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_02_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_02_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_02_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202703(Base):
    __tablename__ = 'cost_events_2027_03'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_03_pkey'),
        Index('cost_events_2027_03_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_03_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_03_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_03_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_03_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_03_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_03_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202704(Base):
    __tablename__ = 'cost_events_2027_04'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_04_pkey'),
        Index('cost_events_2027_04_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_04_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_04_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_04_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_04_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_04_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_04_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202705(Base):
    __tablename__ = 'cost_events_2027_05'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_05_pkey'),
        Index('cost_events_2027_05_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_05_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_05_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_05_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_05_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_05_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_05_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202706(Base):
    __tablename__ = 'cost_events_2027_06'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_06_pkey'),
        Index('cost_events_2027_06_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_06_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_06_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_06_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_06_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_06_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_06_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202707(Base):
    __tablename__ = 'cost_events_2027_07'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_07_pkey'),
        Index('cost_events_2027_07_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_07_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_07_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_07_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_07_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_07_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_07_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202708(Base):
    __tablename__ = 'cost_events_2027_08'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_08_pkey'),
        Index('cost_events_2027_08_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_08_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_08_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_08_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_08_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_08_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_08_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202709(Base):
    __tablename__ = 'cost_events_2027_09'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_09_pkey'),
        Index('cost_events_2027_09_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_09_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_09_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_09_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_09_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_09_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_09_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202710(Base):
    __tablename__ = 'cost_events_2027_10'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_10_pkey'),
        Index('cost_events_2027_10_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_10_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_10_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_10_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_10_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_10_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_10_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202711(Base):
    __tablename__ = 'cost_events_2027_11'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_11_pkey'),
        Index('cost_events_2027_11_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_11_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_11_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_11_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_11_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_11_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_11_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202712(Base):
    __tablename__ = 'cost_events_2027_12'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2027_12_pkey'),
        Index('cost_events_2027_12_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2027_12_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2027_12_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2027_12_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2027_12_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2027_12_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2027_12_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202801(Base):
    __tablename__ = 'cost_events_2028_01'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2028_01_pkey'),
        Index('cost_events_2028_01_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2028_01_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2028_01_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2028_01_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2028_01_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2028_01_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2028_01_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202802(Base):
    __tablename__ = 'cost_events_2028_02'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2028_02_pkey'),
        Index('cost_events_2028_02_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2028_02_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2028_02_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2028_02_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2028_02_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2028_02_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2028_02_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202803(Base):
    __tablename__ = 'cost_events_2028_03'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2028_03_pkey'),
        Index('cost_events_2028_03_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2028_03_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2028_03_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2028_03_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2028_03_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2028_03_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2028_03_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEvents202804(Base):
    __tablename__ = 'cost_events_2028_04'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_2028_04_pkey'),
        Index('cost_events_2028_04_occurred_at_idx', 'occurred_at'),
        Index('cost_events_2028_04_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_2028_04_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_2028_04_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_2028_04_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_2028_04_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_2028_04_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CostEventsDefault(Base):
    __tablename__ = 'cost_events_default'
    __table_args__ = (
        PrimaryKeyConstraint('id', 'occurred_at', name='cost_events_default_pkey'),
        Index('cost_events_default_occurred_at_idx', 'occurred_at'),
        Index('cost_events_default_organization_id_occurred_at_idx', 'organization_id', 'occurred_at'),
        Index('cost_events_default_provider_occurred_at_idx', 'provider', 'occurred_at'),
        Index('cost_events_default_service_type_occurred_at_idx', 'service_type', 'occurred_at'),
        Index('cost_events_default_source_module_occurred_at_idx', 'source_module', 'occurred_at'),
        Index('cost_events_default_source_type_source_id_idx', 'source_type', 'source_id'),
        Index('cost_events_default_user_id_occurred_at_idx', 'user_id', 'occurred_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    occurred_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), primary_key=True)
    service_type: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    source_module: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_type: Mapped[str] = mapped_column(Text, nullable=False)
    unit_primary_count: Mapped[decimal.Decimal] = mapped_column(Numeric(20, 6), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    usd_amount: Mapped[decimal.Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    pricing_version: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    model: Mapped[Optional[str]] = mapped_column(Text)
    source_type: Mapped[Optional[str]] = mapped_column(Text)
    source_id: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_type: Mapped[Optional[str]] = mapped_column(Text)
    unit_secondary_count: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(20, 6))
    region: Mapped[Optional[str]] = mapped_column(Text)
    environment: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)


class CreditWallets(Base):
    __tablename__ = 'credit_wallets'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='credit_wallets_pkey'),
        Index('credit_wallets_scope_id_key', 'scope_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    scope_id: Mapped[str] = mapped_column(Text, nullable=False)
    credits_monthly: Mapped[int] = mapped_column(Integer, nullable=False)
    credits_used: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    bonus_credits: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    top_up_balance_cents: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    last_reset_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    next_reset_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)

    credit_transactions: Mapped[list['CreditTransactions']] = relationship('CreditTransactions', back_populates='wallet')


class CurriculumDocIntegrityAlerts(Base):
    __tablename__ = 'curriculum_doc_integrity_alerts'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='curriculum_doc_integrity_alerts_pkey'),
        Index('curriculum_doc_integrity_alerts_checked_at_idx', 'checked_at'),
        Index('curriculum_doc_integrity_alerts_doc_id_resolved_at_idx', 'doc_id', 'resolved_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    doc_id: Mapped[str] = mapped_column(Text, nullable=False)
    expected_hash: Mapped[str] = mapped_column(Text, nullable=False)
    actual_hash: Mapped[str] = mapped_column(Text, nullable=False)
    update_count: Mapped[int] = mapped_column(Integer, nullable=False)
    checked_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(precision=3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    branch_id: Mapped[Optional[str]] = mapped_column(Text)
    resolved_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(precision=3))
    resolved_by: Mapped[Optional[str]] = mapped_column(Text)
    resolved_note: Mapped[Optional[str]] = mapped_column(Text)


class CurriculumDocs(Base):
    __tablename__ = 'curriculum_docs'
    __table_args__ = (
        ForeignKeyConstraint(['parent_doc_id'], ['curriculum_docs.id'], ondelete='SET NULL', onupdate='CASCADE', name='curriculum_docs_parent_doc_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_docs_pkey'),
        Index('curriculum_docs_parent_doc_id_idx', 'parent_doc_id'),
        Index('curriculum_docs_scope_target_type_target_id_key', 'scope', 'target_type', 'target_id', unique=True),
        Index('curriculum_docs_target_type_target_id_idx', 'target_type', 'target_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    scope: Mapped[Docscope] = mapped_column(Enum(Docscope, values_callable=lambda cls: [member.value for member in cls], name='DocScope'), nullable=False)
    target_type: Mapped[str] = mapped_column(Text, nullable=False)
    target_id: Mapped[str] = mapped_column(Text, nullable=False)
    latest_state_vector: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    latest_content_hash: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(precision=3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(precision=3), nullable=False)
    parent_doc_id: Mapped[Optional[str]] = mapped_column(Text)
    parent_state_vector: Mapped[Optional[bytes]] = mapped_column(LargeBinary)

    parent_doc: Mapped[Optional['CurriculumDocs']] = relationship('CurriculumDocs', remote_side=[id], back_populates='parent_doc_reverse')
    parent_doc_reverse: Mapped[list['CurriculumDocs']] = relationship('CurriculumDocs', remote_side=[parent_doc_id], back_populates='parent_doc')
    curriculum_doc_branches: Mapped[list['CurriculumDocBranches']] = relationship('CurriculumDocBranches', back_populates='doc')
    curriculum_doc_snapshots: Mapped[list['CurriculumDocSnapshots']] = relationship('CurriculumDocSnapshots', back_populates='doc')
    curriculum_doc_versions: Mapped[list['CurriculumDocVersions']] = relationship('CurriculumDocVersions', back_populates='doc')
    curriculum_doc_updates: Mapped[list['CurriculumDocUpdates']] = relationship('CurriculumDocUpdates', back_populates='doc')
    lesson_video_blocks: Mapped[list['LessonVideoBlocks']] = relationship('LessonVideoBlocks', back_populates='doc')


class CurriculumTemplates(Base):
    __tablename__ = 'curriculum_templates'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='curriculum_templates_pkey'),
        Index('curriculum_templates_family_slug_days_per_week_idd_mode_key', 'family_slug', 'days_per_week', 'idd_mode', unique=True),
        Index('curriculum_templates_slug_key', 'slug', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, nullable=False)
    model_type: Mapped[Curriculummodeltype] = mapped_column(Enum(Curriculummodeltype, values_callable=lambda cls: [member.value for member in cls], name='CurriculumModelType'), nullable=False)
    total_weeks: Mapped[int] = mapped_column(Integer, nullable=False)
    is_published: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    days_per_week: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('2'))
    family_slug: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'36-weeks'::text"))
    idd_mode: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    description: Mapped[Optional[str]] = mapped_column(Text)

    curriculum_units: Mapped[list['CurriculumUnits']] = relationship('CurriculumUnits', back_populates='template')
    org_curriculum_subscriptions: Mapped[list['OrgCurriculumSubscriptions']] = relationship('OrgCurriculumSubscriptions', back_populates='template')
    class_curricula: Mapped[list['ClassCurricula']] = relationship('ClassCurricula', back_populates='template')


class CurriculumVideoCaches(Base):
    __tablename__ = 'curriculum_video_caches'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='curriculum_video_caches_pkey'),
        Index('curriculum_video_caches_query_hash_key', 'query_hash', unique=True),
        Index('curriculum_video_caches_video_id_idx', 'video_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    query_hash: Mapped[str] = mapped_column(Text, nullable=False)
    query: Mapped[str] = mapped_column(Text, nullable=False)
    grade: Mapped[int] = mapped_column(Integer, nullable=False)
    idd_mode: Mapped[bool] = mapped_column(Boolean, nullable=False)
    video_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    channel_id: Mapped[str] = mapped_column(Text, nullable=False)
    channel_name: Mapped[str] = mapped_column(Text, nullable=False)
    duration_sec: Mapped[int] = mapped_column(Integer, nullable=False)
    has_captions: Mapped[bool] = mapped_column(Boolean, nullable=False)
    picked_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))


class Invitations(Base):
    __tablename__ = 'invitations'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='invitations_pkey'),
        Index('invitations_email_idx', 'email'),
        Index('invitations_inviter_id_idx', 'inviter_id'),
        Index('invitations_organization_id_idx', 'organization_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    email: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'pending'::text"))
    expires_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    inviter_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))


class Jwks(Base):
    __tablename__ = 'jwks'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='jwks_pkey'),
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    public_key: Mapped[str] = mapped_column(Text, nullable=False)
    private_key: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))


class OrganizationAuditLogs(Base):
    __tablename__ = 'organization_audit_logs'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='organization_audit_logs_pkey'),
        Index('organization_audit_logs_correlation_id_idx', 'correlation_id'),
        Index('organization_audit_logs_event_created_at_idx', 'event', 'created_at'),
        Index('organization_audit_logs_organization_id_category_created_at_idx', 'organization_id', 'category', 'created_at'),
        Index('organization_audit_logs_organization_id_created_at_idx', 'organization_id', 'created_at'),
        Index('organization_audit_logs_user_id_created_at_idx', 'user_id', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    actor_type: Mapped[Actortype] = mapped_column(Enum(Actortype, values_callable=lambda cls: [member.value for member in cls], name='ActorType'), nullable=False)
    event: Mapped[Ssoauditevent] = mapped_column(Enum(Ssoauditevent, values_callable=lambda cls: [member.value for member in cls], name='SsoAuditEvent'), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    category: Mapped[str] = mapped_column(Text, nullable=False)
    action_label: Mapped[str] = mapped_column(Text, nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    actor_id: Mapped[Optional[str]] = mapped_column(Text)
    previous_state: Mapped[Optional[dict]] = mapped_column(JSONB)
    new_state: Mapped[Optional[dict]] = mapped_column(JSONB)
    ip_address: Mapped[Optional[str]] = mapped_column(Text)
    user_agent: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)
    actor_email: Mapped[Optional[str]] = mapped_column(Text)
    actor_name: Mapped[Optional[str]] = mapped_column(Text)
    target_user_id: Mapped[Optional[str]] = mapped_column(Text)
    target_user_email: Mapped[Optional[str]] = mapped_column(Text)
    target_user_name: Mapped[Optional[str]] = mapped_column(Text)
    organization_name: Mapped[Optional[str]] = mapped_column(Text)
    correlation_id: Mapped[Optional[str]] = mapped_column(Text)


class ReadyMadeWorkSimulationVersions(Base):
    __tablename__ = 'ready_made_work_simulation_versions'
    __table_args__ = (
        ForeignKeyConstraint(['ready_made_id'], ['ready_made_work_simulations.id'], ondelete='CASCADE', onupdate='CASCADE', name='ready_made_work_simulation_versions_ready_made_id_fkey'),
        PrimaryKeyConstraint('id', name='ready_made_work_simulation_versions_pkey'),
        Index('ready_made_work_simulation_versions_ready_made_id_created_a_idx', 'ready_made_id', 'created_at'),
        Index('ready_made_work_simulation_versions_ready_made_id_version_key', 'ready_made_id', 'version', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    ready_made_id: Mapped[str] = mapped_column(Text, nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    schema_version: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    payload: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    checksum: Mapped[Optional[str]] = mapped_column(Text)
    source_model: Mapped[Optional[str]] = mapped_column(Text)
    generated_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    ready_made: Mapped['ReadyMadeWorkSimulations'] = relationship('ReadyMadeWorkSimulations', foreign_keys=[ready_made_id], back_populates='ready_made_work_simulation_versions_ready_made')
    ready_made_work_simulations_current_version: Mapped[list['ReadyMadeWorkSimulations']] = relationship('ReadyMadeWorkSimulations', foreign_keys='[ReadyMadeWorkSimulations.current_version_id]', back_populates='current_version')


class ReadyMadeWorkSimulations(Base):
    __tablename__ = 'ready_made_work_simulations'
    __table_args__ = (
        ForeignKeyConstraint(['current_version_id'], ['ready_made_work_simulation_versions.id'], ondelete='SET NULL', onupdate='CASCADE', name='ready_made_work_simulations_current_version_id_fkey'),
        PrimaryKeyConstraint('id', name='ready_made_work_simulations_pkey'),
        Index('ready_made_work_simulations_cluster_role_status_variant_ind_idx', 'cluster', 'role', 'status', 'variant_index'),
        Index('ready_made_work_simulations_cluster_role_variant_index_key', 'cluster', 'role', 'variant_index', unique=True),
        Index('ready_made_work_simulations_current_version_id_key', 'current_version_id', unique=True),
        Index('ready_made_work_simulations_status_cluster_idx', 'status', 'cluster')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    cluster: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    status: Mapped[Readymadeworksimulationstatus] = mapped_column(Enum(Readymadeworksimulationstatus, values_callable=lambda cls: [member.value for member in cls], name='ReadyMadeWorkSimulationStatus'), nullable=False, server_default=text('\'active\'::"ReadyMadeWorkSimulationStatus"'))
    blueprint: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    variant_index: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    visibility_mode: Mapped[Adminworksimulationvisibilitymode] = mapped_column(Enum(Adminworksimulationvisibilitymode, values_callable=lambda cls: [member.value for member in cls], name='AdminWorkSimulationVisibilityMode'), nullable=False, server_default=text('\'all_orgs\'::"AdminWorkSimulationVisibilityMode"'))
    has_image: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    name: Mapped[Optional[str]] = mapped_column(Text)
    description: Mapped[Optional[str]] = mapped_column(Text)
    goal: Mapped[Optional[str]] = mapped_column(Text)
    source_model: Mapped[Optional[str]] = mapped_column(Text)
    generated_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    current_version_id: Mapped[Optional[str]] = mapped_column(Text)
    image_url: Mapped[Optional[str]] = mapped_column(Text)

    ready_made_work_simulation_versions_ready_made: Mapped[list['ReadyMadeWorkSimulationVersions']] = relationship('ReadyMadeWorkSimulationVersions', foreign_keys='[ReadyMadeWorkSimulationVersions.ready_made_id]', back_populates='ready_made')
    current_version: Mapped[Optional['ReadyMadeWorkSimulationVersions']] = relationship('ReadyMadeWorkSimulationVersions', foreign_keys=[current_version_id], back_populates='ready_made_work_simulations_current_version')
    admin_simulation_generation_items: Mapped[list['AdminSimulationGenerationItems']] = relationship('AdminSimulationGenerationItems', back_populates='template')
    ready_made_work_simulation_org_access: Mapped[list['ReadyMadeWorkSimulationOrgAccess']] = relationship('ReadyMadeWorkSimulationOrgAccess', back_populates='ready_made')


class ScimProviders(Base):
    __tablename__ = 'scim_providers'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='scim_providers_pkey'),
        Index('scim_providers_organization_id_idx', 'organization_id'),
        Index('scim_providers_provider_id_key', 'provider_id', unique=True),
        Index('scim_providers_scim_token_key', 'scim_token', unique=True),
        Index('scim_providers_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    provider_id: Mapped[str] = mapped_column(Text, nullable=False)
    scim_token: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    user_id: Mapped[Optional[str]] = mapped_column(Text)


class Sessions(Base):
    __tablename__ = 'sessions'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='sessions_pkey'),
        Index('sessions_expires_at_idx', 'expires_at'),
        Index('sessions_token_key', 'token', unique=True),
        Index('sessions_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    token: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    ip_address: Mapped[Optional[str]] = mapped_column(Text)
    user_agent: Mapped[Optional[str]] = mapped_column(Text)
    active_organization_id: Mapped[Optional[str]] = mapped_column(Text)
    impersonated_by: Mapped[Optional[str]] = mapped_column(Text)


class TeksStandards(Base):
    __tablename__ = 'teks_standards'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='teks_standards_pkey'),
        Index('teks_standards_code_key', 'code', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    code: Mapped[str] = mapped_column(Text, nullable=False)
    chapter: Mapped[str] = mapped_column(Text, nullable=False)
    section: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    grade_level: Mapped[Optional[str]] = mapped_column(Text)

    curriculum_lessons: Mapped[list['CurriculumLessons']] = relationship('CurriculumLessons', back_populates='teks_standard')
    curriculum_questions: Mapped[list['CurriculumQuestions']] = relationship('CurriculumQuestions', back_populates='teks_standard')
    class_curriculum_lessons: Mapped[list['ClassCurriculumLessons']] = relationship('ClassCurriculumLessons', back_populates='teks_standard')
    class_curriculum_questions: Mapped[list['ClassCurriculumQuestions']] = relationship('ClassCurriculumQuestions', back_populates='teks_standard')


class TokenRevocations(Base):
    __tablename__ = 'token_revocations'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='token_revocations_pkey'),
        Index('token_revocations_expires_at_idx', 'expires_at'),
        Index('token_revocations_jti_key', 'jti', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    jti: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))


class Users(Base):
    __tablename__ = 'users'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='users_pkey'),
        Index('users_admin_role_owner_unique', 'admin_role', postgresql_where='(admin_role = \'OWNER\'::"AdminRole")', unique=True),
        Index('users_banned_active_idx', 'banned', postgresql_where='(banned = true)'),
        Index('users_email_key', 'email', unique=True),
        Index('users_role_idx', 'role')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    email: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[Userstatus] = mapped_column(Enum(Userstatus, values_callable=lambda cls: [member.value for member in cls], name='UserStatus'), nullable=False, server_default=text('\'ACTIVE\'::"UserStatus"'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    banned: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    role: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'user'::text"))
    email_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    name: Mapped[Optional[str]] = mapped_column(Text)
    password_hash: Mapped[Optional[str]] = mapped_column(Text)
    image: Mapped[Optional[str]] = mapped_column(Text)
    active_organization_id: Mapped[Optional[str]] = mapped_column(Text)
    admin_role: Mapped[Optional[Adminrole]] = mapped_column(Enum(Adminrole, values_callable=lambda cls: [member.value for member in cls], name='AdminRole'))
    ban_expires_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    ban_reason: Mapped[Optional[str]] = mapped_column(Text)
    email_verified_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    admin_simulation_generation_batches: Mapped[list['AdminSimulationGenerationBatches']] = relationship('AdminSimulationGenerationBatches', back_populates='admin')
    cv_builder_drafts: Mapped[list['CvBuilderDrafts']] = relationship('CvBuilderDrafts', back_populates='user')
    notifications: Mapped[list['Notifications']] = relationship('Notifications', back_populates='user')
    organizations: Mapped[list['Organizations']] = relationship('Organizations', back_populates='created_by_user')
    password_reset_tokens: Mapped[list['PasswordResetTokens']] = relationship('PasswordResetTokens', back_populates='user')
    sse_tickets: Mapped[list['SseTickets']] = relationship('SseTickets', back_populates='user')
    sso_identities: Mapped[list['SsoIdentities']] = relationship('SsoIdentities', back_populates='user')
    student_portfolio_items: Mapped[list['StudentPortfolioItems']] = relationship('StudentPortfolioItems', back_populates='student')
    user_profiles: Mapped[list['UserProfiles']] = relationship('UserProfiles', back_populates='user')
    admin_organization_assignments_assigned_by_user: Mapped[list['AdminOrganizationAssignments']] = relationship('AdminOrganizationAssignments', foreign_keys='[AdminOrganizationAssignments.assigned_by_user_id]', back_populates='assigned_by_user')
    admin_organization_assignments_user: Mapped[list['AdminOrganizationAssignments']] = relationship('AdminOrganizationAssignments', foreign_keys='[AdminOrganizationAssignments.user_id]', back_populates='user')
    classes: Mapped[list['Classes']] = relationship('Classes', back_populates='teacher')
    cv_analysis_sessions: Mapped[list['CvAnalysisSessions']] = relationship('CvAnalysisSessions', back_populates='user')
    interview_sessions: Mapped[list['InterviewSessions']] = relationship('InterviewSessions', back_populates='user')
    organization_members_invited_by_user: Mapped[list['OrganizationMembers']] = relationship('OrganizationMembers', foreign_keys='[OrganizationMembers.invited_by_user_id]', back_populates='invited_by_user')
    organization_members_user: Mapped[list['OrganizationMembers']] = relationship('OrganizationMembers', foreign_keys='[OrganizationMembers.user_id]', back_populates='user')
    refresh_tokens: Mapped[list['RefreshTokens']] = relationship('RefreshTokens', back_populates='user')
    simulation_sessions: Mapped[list['SimulationSessions']] = relationship('SimulationSessions', back_populates='user')
    simulation_workflow_run_access: Mapped[list['SimulationWorkflowRunAccess']] = relationship('SimulationWorkflowRunAccess', back_populates='user')
    speech_coach_sessions: Mapped[list['SpeechCoachSessions']] = relationship('SpeechCoachSessions', back_populates='user')
    user_invites_created_by_user: Mapped[list['UserInvites']] = relationship('UserInvites', foreign_keys='[UserInvites.created_by_user_id]', back_populates='created_by_user')
    user_invites_revoked_by_user: Mapped[list['UserInvites']] = relationship('UserInvites', foreign_keys='[UserInvites.revoked_by_user_id]', back_populates='revoked_by_user')
    user_invites_user: Mapped[list['UserInvites']] = relationship('UserInvites', foreign_keys='[UserInvites.user_id]', back_populates='user')
    class_announcements: Mapped[list['ClassAnnouncements']] = relationship('ClassAnnouncements', back_populates='author')
    class_enrollments: Mapped[list['ClassEnrollments']] = relationship('ClassEnrollments', back_populates='student')
    simulation_generation_jobs: Mapped[list['SimulationGenerationJobs']] = relationship('SimulationGenerationJobs', back_populates='user')
    simulation_scene_progress: Mapped[list['SimulationSceneProgress']] = relationship('SimulationSceneProgress', back_populates='user')
    simulation_scene_scores: Mapped[list['SimulationSceneScores']] = relationship('SimulationSceneScores', back_populates='user')
    peer_review_assignments_reviewee: Mapped[list['PeerReviewAssignments']] = relationship('PeerReviewAssignments', foreign_keys='[PeerReviewAssignments.reviewee_id]', back_populates='reviewee')
    peer_review_assignments_reviewer: Mapped[list['PeerReviewAssignments']] = relationship('PeerReviewAssignments', foreign_keys='[PeerReviewAssignments.reviewer_id]', back_populates='reviewer')
    simulation_choice_stage_responses: Mapped[list['SimulationChoiceStageResponses']] = relationship('SimulationChoiceStageResponses', back_populates='user')
    student_lesson_progress: Mapped[list['StudentLessonProgress']] = relationship('StudentLessonProgress', back_populates='user')
    student_quiz_submissions: Mapped[list['StudentQuizSubmissions']] = relationship('StudentQuizSubmissions', back_populates='user')
    student_test_submissions: Mapped[list['StudentTestSubmissions']] = relationship('StudentTestSubmissions', back_populates='user')
    simulation_classify_placements: Mapped[list['SimulationClassifyPlacements']] = relationship('SimulationClassifyPlacements', back_populates='user')
    student_lesson_workspaces: Mapped[list['StudentLessonWorkspaces']] = relationship('StudentLessonWorkspaces', back_populates='student')
    interaction_turn_scores: Mapped[list['InteractionTurnScores']] = relationship('InteractionTurnScores', back_populates='user')


class Verifications(Base):
    __tablename__ = 'verifications'
    __table_args__ = (
        PrimaryKeyConstraint('id', name='verifications_pkey'),
        Index('verifications_identifier_idx', 'identifier')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    identifier: Mapped[str] = mapped_column(Text, nullable=False)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)


class AdminSimulationGenerationBatches(Base):
    __tablename__ = 'admin_simulation_generation_batches'
    __table_args__ = (
        ForeignKeyConstraint(['admin_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='admin_simulation_generation_batches_admin_id_fkey'),
        PrimaryKeyConstraint('id', name='admin_simulation_generation_batches_pkey'),
        Index('admin_simulation_generation_batches_admin_id_created_at_idx', 'admin_id', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    admin_id: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[Adminsimulationgenerationbatchstatus] = mapped_column(Enum(Adminsimulationgenerationbatchstatus, values_callable=lambda cls: [member.value for member in cls], name='AdminSimulationGenerationBatchStatus'), nullable=False, server_default=text('\'queued\'::"AdminSimulationGenerationBatchStatus"'))
    visibility_mode: Mapped[Adminworksimulationvisibilitymode] = mapped_column(Enum(Adminworksimulationvisibilitymode, values_callable=lambda cls: [member.value for member in cls], name='AdminWorkSimulationVisibilityMode'), nullable=False, server_default=text('\'all_orgs\'::"AdminWorkSimulationVisibilityMode"'))
    organization_ids: Mapped[dict] = mapped_column(JSONB, nullable=False)
    rows: Mapped[dict] = mapped_column(JSONB, nullable=False)
    total_items: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    completed_items: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    failed_items: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    progress_percent: Mapped[float] = mapped_column(Double(53), nullable=False, server_default=text('0'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    started_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    completed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    admin: Mapped['Users'] = relationship('Users', back_populates='admin_simulation_generation_batches')
    admin_simulation_generation_items: Mapped[list['AdminSimulationGenerationItems']] = relationship('AdminSimulationGenerationItems', back_populates='batch')


class CurriculumDocBranches(Base):
    __tablename__ = 'curriculum_doc_branches'
    __table_args__ = (
        ForeignKeyConstraint(['doc_id'], ['curriculum_docs.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_doc_branches_doc_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_doc_branches_pkey'),
        Index('curriculum_doc_branches_doc_id_name_key', 'doc_id', 'name', unique=True),
        Index('curriculum_doc_branches_doc_id_status_idx', 'doc_id', 'status')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    doc_id: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[Branchstatus] = mapped_column(Enum(Branchstatus, values_callable=lambda cls: [member.value for member in cls], name='BranchStatus'), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(precision=3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    parent_branch_id: Mapped[Optional[str]] = mapped_column(Text)
    forked_at_version: Mapped[Optional[str]] = mapped_column(Text)
    merged_into_id: Mapped[Optional[str]] = mapped_column(Text)
    merged_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(precision=3))

    doc: Mapped['CurriculumDocs'] = relationship('CurriculumDocs', back_populates='curriculum_doc_branches')
    curriculum_doc_updates: Mapped[list['CurriculumDocUpdates']] = relationship('CurriculumDocUpdates', back_populates='branch')


class CurriculumDocSnapshots(Base):
    __tablename__ = 'curriculum_doc_snapshots'
    __table_args__ = (
        ForeignKeyConstraint(['doc_id'], ['curriculum_docs.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_doc_snapshots_doc_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_doc_snapshots_pkey'),
        Index('curriculum_doc_snapshots_doc_id_branch_id_created_at_idx', 'doc_id', 'branch_id', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    doc_id: Mapped[str] = mapped_column(Text, nullable=False)
    state_vector: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    snapshot_blob: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    content_hash: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(precision=3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    branch_id: Mapped[Optional[str]] = mapped_column(Text)

    doc: Mapped['CurriculumDocs'] = relationship('CurriculumDocs', back_populates='curriculum_doc_snapshots')


class CurriculumDocVersions(Base):
    __tablename__ = 'curriculum_doc_versions'
    __table_args__ = (
        ForeignKeyConstraint(['doc_id'], ['curriculum_docs.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_doc_versions_doc_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_doc_versions_pkey'),
        Index('curriculum_doc_versions_doc_id_branch_id_idx', 'doc_id', 'branch_id'),
        Index('curriculum_doc_versions_doc_id_branch_id_name_key', 'doc_id', 'branch_id', 'name', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    doc_id: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    state_vector: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(precision=3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    branch_id: Mapped[Optional[str]] = mapped_column(Text)
    author_id: Mapped[Optional[str]] = mapped_column(Text)
    summary: Mapped[Optional[str]] = mapped_column(Text)

    doc: Mapped['CurriculumDocs'] = relationship('CurriculumDocs', back_populates='curriculum_doc_versions')


class CurriculumUnits(Base):
    __tablename__ = 'curriculum_units'
    __table_args__ = (
        ForeignKeyConstraint(['template_id'], ['curriculum_templates.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_units_template_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_units_pkey'),
        Index('curriculum_units_template_id_order_key', 'template_id', 'order', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    template_id: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    tool_type: Mapped[Optional[Curriculumtooltype]] = mapped_column(Enum(Curriculumtooltype, values_callable=lambda cls: [member.value for member in cls], name='CurriculumToolType'))
    teks_code: Mapped[Optional[str]] = mapped_column(Text)
    teks_description: Mapped[Optional[str]] = mapped_column(Text)

    template: Mapped['CurriculumTemplates'] = relationship('CurriculumTemplates', back_populates='curriculum_units')
    curriculum_weeks: Mapped[list['CurriculumWeeks']] = relationship('CurriculumWeeks', back_populates='unit')
    class_curriculum_units: Mapped[list['ClassCurriculumUnits']] = relationship('ClassCurriculumUnits', back_populates='source_unit')


class CvBuilderDrafts(Base):
    __tablename__ = 'cv_builder_drafts'
    __table_args__ = (
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='cv_builder_drafts_user_id_fkey'),
        PrimaryKeyConstraint('id', name='cv_builder_drafts_pkey'),
        Index('cv_builder_drafts_user_id_session_id_key', 'user_id', 'session_id', unique=True),
        Index('cv_builder_drafts_user_id_updated_at_idx', 'user_id', 'updated_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    template_id: Mapped[str] = mapped_column(Text, nullable=False)
    doc: Mapped[dict] = mapped_column(JSONB, nullable=False)
    section_completion: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    title: Mapped[Optional[str]] = mapped_column(Text)

    user: Mapped['Users'] = relationship('Users', back_populates='cv_builder_drafts')


class Notifications(Base):
    __tablename__ = 'notifications'
    __table_args__ = (
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='notifications_user_id_fkey'),
        PrimaryKeyConstraint('id', name='notifications_pkey'),
        Index('notifications_user_id_external_key_key', 'user_id', 'external_key', unique=True),
        Index('notifications_user_id_is_read_created_at_idx', 'user_id', 'is_read', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    type: Mapped[NotificationType] = mapped_column(Enum(NotificationType, values_callable=lambda cls: [member.value for member in cls], name='notification_type'), nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)
    read_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    external_key: Mapped[Optional[str]] = mapped_column(Text)

    user: Mapped['Users'] = relationship('Users', back_populates='notifications')


class Organizations(Base):
    __tablename__ = 'organizations'
    __table_args__ = (
        ForeignKeyConstraint(['created_by_user_id'], ['users.id'], ondelete='SET NULL', onupdate='CASCADE', name='organizations_created_by_user_id_fkey'),
        PrimaryKeyConstraint('id', name='organizations_pkey'),
        Index('organizations_login_slug_key', 'login_slug', unique=True),
        Index('organizations_slug_key', 'slug', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, nullable=False)
    tokens_monthly: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    token_start_date: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    billing_model: Mapped[Billingmodel] = mapped_column(Enum(Billingmodel, values_callable=lambda cls: [member.value for member in cls], name='BillingModel'), nullable=False, server_default=text('\'INDIVIDUAL\'::"BillingModel"'))
    max_concurrent_sessions: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    timezone: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'UTC'::text"))
    token_end_date: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    daily_session_limits: Mapped[Optional[dict]] = mapped_column(JSONB)
    login_slug: Mapped[Optional[str]] = mapped_column(Text)
    created_by_user_id: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)
    price_per_token: Mapped[Optional[decimal.Decimal]] = mapped_column(Numeric(10, 6))
    contract_total_cents: Mapped[Optional[int]] = mapped_column(Integer)

    created_by_user: Mapped[Optional['Users']] = relationship('Users', back_populates='organizations')
    admin_audit_logs: Mapped[list['AdminAuditLogs']] = relationship('AdminAuditLogs', back_populates='organization')
    admin_organization_assignments: Mapped[list['AdminOrganizationAssignments']] = relationship('AdminOrganizationAssignments', back_populates='organization')
    classes: Mapped[list['Classes']] = relationship('Classes', back_populates='organization')
    credit_pools: Mapped[list['CreditPools']] = relationship('CreditPools', back_populates='organization')
    cv_analysis_sessions: Mapped[list['CvAnalysisSessions']] = relationship('CvAnalysisSessions', back_populates='organization')
    interview_sessions: Mapped[list['InterviewSessions']] = relationship('InterviewSessions', back_populates='organization')
    org_curriculum_subscriptions: Mapped[list['OrgCurriculumSubscriptions']] = relationship('OrgCurriculumSubscriptions', back_populates='organization')
    organization_members: Mapped[list['OrganizationMembers']] = relationship('OrganizationMembers', back_populates='organization')
    ready_made_work_simulation_org_access: Mapped[list['ReadyMadeWorkSimulationOrgAccess']] = relationship('ReadyMadeWorkSimulationOrgAccess', back_populates='organization')
    simulation_sessions: Mapped[list['SimulationSessions']] = relationship('SimulationSessions', back_populates='organization')
    simulation_workflow_run_access: Mapped[list['SimulationWorkflowRunAccess']] = relationship('SimulationWorkflowRunAccess', back_populates='organization')
    speech_coach_sessions: Mapped[list['SpeechCoachSessions']] = relationship('SpeechCoachSessions', back_populates='organization')
    sso_configs: Mapped[list['SsoConfigs']] = relationship('SsoConfigs', back_populates='organization')
    usage_alerts: Mapped[list['UsageAlerts']] = relationship('UsageAlerts', back_populates='organization')
    user_invites: Mapped[list['UserInvites']] = relationship('UserInvites', back_populates='organization')
    credit_transactions: Mapped[list['CreditTransactions']] = relationship('CreditTransactions', back_populates='organization')
    sso_domains: Mapped[list['SsoDomains']] = relationship('SsoDomains', back_populates='organization')
    interaction_conversation_sessions: Mapped[list['InteractionConversationSessions']] = relationship('InteractionConversationSessions', back_populates='organization')


class PasswordResetTokens(Base):
    __tablename__ = 'password_reset_tokens'
    __table_args__ = (
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='password_reset_tokens_user_id_fkey'),
        PrimaryKeyConstraint('id', name='password_reset_tokens_pkey'),
        Index('password_reset_tokens_expires_at_idx', 'expires_at'),
        Index('password_reset_tokens_token_hash_key', 'token_hash', unique=True),
        Index('password_reset_tokens_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    token_hash: Mapped[Optional[str]] = mapped_column(Text)

    user: Mapped['Users'] = relationship('Users', back_populates='password_reset_tokens')


class SseTickets(Base):
    __tablename__ = 'sse_tickets'
    __table_args__ = (
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='sse_tickets_user_id_fkey'),
        PrimaryKeyConstraint('id', name='sse_tickets_pkey'),
        Index('sse_tickets_expires_at_idx', 'expires_at'),
        Index('sse_tickets_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    consumed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    user: Mapped['Users'] = relationship('Users', back_populates='sse_tickets')


class SsoIdentities(Base):
    __tablename__ = 'sso_identities'
    __table_args__ = (
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='sso_identities_user_id_fkey'),
        PrimaryKeyConstraint('id', name='sso_identities_pkey'),
        Index('sso_identities_provider_email_key', 'provider', 'email', unique=True),
        Index('sso_identities_provider_provider_user_id_key', 'provider', 'provider_user_id', unique=True),
        Index('sso_identities_provider_session_index_idx', 'provider', 'session_index'),
        Index('sso_identities_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[Ssoprovider] = mapped_column(Enum(Ssoprovider, values_callable=lambda cls: [member.value for member in cls], name='SsoProvider'), nullable=False)
    provider_user_id: Mapped[str] = mapped_column(Text, nullable=False)
    email: Mapped[str] = mapped_column(Text, nullable=False)
    linked_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    attributes: Mapped[Optional[dict]] = mapped_column(JSONB)
    last_login_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    session_index: Mapped[Optional[str]] = mapped_column(Text)

    user: Mapped['Users'] = relationship('Users', back_populates='sso_identities')
    refresh_tokens: Mapped[list['RefreshTokens']] = relationship('RefreshTokens', back_populates='sso_identity')


class StudentPortfolioItems(Base):
    __tablename__ = 'student_portfolio_items'
    __table_args__ = (
        ForeignKeyConstraint(['student_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_portfolio_items_student_id_fkey'),
        PrimaryKeyConstraint('id', name='student_portfolio_items_pkey')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    student_id: Mapped[str] = mapped_column(Text, nullable=False)
    item_type: Mapped[Portfolioitemtype] = mapped_column(Enum(Portfolioitemtype, values_callable=lambda cls: [member.value for member in cls], name='PortfolioItemType'), nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    featured: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    lesson_id: Mapped[Optional[str]] = mapped_column(Text)
    cv_session_id: Mapped[Optional[str]] = mapped_column(Text)
    speech_session_id: Mapped[Optional[str]] = mapped_column(Text)
    content: Mapped[Optional[dict]] = mapped_column(JSONB)
    interview_session_id: Mapped[Optional[str]] = mapped_column(Text)
    simulation_run_id: Mapped[Optional[str]] = mapped_column(Text)

    student: Mapped['Users'] = relationship('Users', back_populates='student_portfolio_items')


class UserProfiles(Base):
    __tablename__ = 'user_profiles'
    __table_args__ = (
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='user_profiles_user_id_fkey'),
        PrimaryKeyConstraint('id', name='user_profiles_pkey'),
        Index('user_profiles_user_id_key', 'user_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    dashboard_tour_completed: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    dashboard_tour_step: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    phone: Mapped[Optional[str]] = mapped_column(Text)
    location: Mapped[Optional[str]] = mapped_column(Text)
    timezone: Mapped[Optional[str]] = mapped_column(Text)
    website: Mapped[Optional[str]] = mapped_column(Text)
    linkedin_url: Mapped[Optional[str]] = mapped_column(Text)
    current_role: Mapped[Optional[str]] = mapped_column(Text)
    current_company: Mapped[Optional[str]] = mapped_column(Text)
    bio: Mapped[Optional[str]] = mapped_column(Text)
    notification_preferences: Mapped[Optional[dict]] = mapped_column(JSONB)
    onboarding_completed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    onboarding_interests: Mapped[Optional[dict]] = mapped_column(JSONB)
    dashboard_tour_completed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    dashboard_tour_started_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    module_tour_state: Mapped[Optional[dict]] = mapped_column(JSONB)

    user: Mapped['Users'] = relationship('Users', back_populates='user_profiles')


class AdminAuditLogs(Base):
    __tablename__ = 'admin_audit_logs'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='SET NULL', onupdate='CASCADE', name='admin_audit_logs_organization_id_fkey'),
        PrimaryKeyConstraint('id', name='admin_audit_logs_pkey'),
        Index('admin_audit_logs_admin_id_created_at_idx', 'admin_id', 'created_at'),
        Index('admin_audit_logs_correlation_id_idx', 'correlation_id'),
        Index('admin_audit_logs_organization_id_created_at_idx', 'organization_id', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    admin_id: Mapped[str] = mapped_column(Text, nullable=False)
    action: Mapped[str] = mapped_column(Text, nullable=False)
    target: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    action_label: Mapped[str] = mapped_column(Text, nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    details: Mapped[Optional[dict]] = mapped_column(JSONB)
    actor_email: Mapped[Optional[str]] = mapped_column(Text)
    actor_name: Mapped[Optional[str]] = mapped_column(Text)
    target_user_id: Mapped[Optional[str]] = mapped_column(Text)
    target_user_email: Mapped[Optional[str]] = mapped_column(Text)
    target_user_name: Mapped[Optional[str]] = mapped_column(Text)
    organization_name: Mapped[Optional[str]] = mapped_column(Text)
    correlation_id: Mapped[Optional[str]] = mapped_column(Text)

    organization: Mapped[Optional['Organizations']] = relationship('Organizations', back_populates='admin_audit_logs')


class AdminOrganizationAssignments(Base):
    __tablename__ = 'admin_organization_assignments'
    __table_args__ = (
        ForeignKeyConstraint(['assigned_by_user_id'], ['users.id'], ondelete='SET NULL', onupdate='CASCADE', name='admin_organization_assignments_assigned_by_user_id_fkey'),
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='admin_organization_assignments_organization_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='admin_organization_assignments_user_id_fkey'),
        PrimaryKeyConstraint('id', name='admin_organization_assignments_pkey'),
        Index('admin_organization_assignments_assigned_by_user_id_idx', 'assigned_by_user_id'),
        Index('admin_organization_assignments_organization_id_idx', 'organization_id'),
        Index('admin_organization_assignments_user_id_idx', 'user_id'),
        Index('admin_organization_assignments_user_id_organization_id_key', 'user_id', 'organization_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    assigned_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    assigned_by_user_id: Mapped[Optional[str]] = mapped_column(Text)

    assigned_by_user: Mapped[Optional['Users']] = relationship('Users', foreign_keys=[assigned_by_user_id], back_populates='admin_organization_assignments_assigned_by_user')
    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='admin_organization_assignments')
    user: Mapped['Users'] = relationship('Users', foreign_keys=[user_id], back_populates='admin_organization_assignments_user')


class AdminSimulationGenerationItems(Base):
    __tablename__ = 'admin_simulation_generation_items'
    __table_args__ = (
        ForeignKeyConstraint(['batch_id'], ['admin_simulation_generation_batches.id'], ondelete='CASCADE', onupdate='CASCADE', name='admin_simulation_generation_items_batch_id_fkey'),
        ForeignKeyConstraint(['template_id'], ['ready_made_work_simulations.id'], ondelete='SET NULL', onupdate='CASCADE', name='admin_simulation_generation_items_template_id_fkey'),
        PrimaryKeyConstraint('id', name='admin_simulation_generation_items_pkey'),
        Index('admin_simulation_generation_items_batch_id_status_idx', 'batch_id', 'status'),
        Index('admin_simulation_generation_items_cluster_role_idx', 'cluster', 'role'),
        Index('admin_simulation_generation_items_workflow_id_run_id_key', 'workflow_id', 'run_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    batch_id: Mapped[str] = mapped_column(Text, nullable=False)
    cluster: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    task_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('3'))
    status: Mapped[Adminsimulationgenerationitemstatus] = mapped_column(Enum(Adminsimulationgenerationitemstatus, values_callable=lambda cls: [member.value for member in cls], name='AdminSimulationGenerationItemStatus'), nullable=False, server_default=text('\'queued\'::"AdminSimulationGenerationItemStatus"'))
    progress_percent: Mapped[float] = mapped_column(Double(53), nullable=False, server_default=text('0'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    template_id: Mapped[Optional[str]] = mapped_column(Text)
    workflow_id: Mapped[Optional[str]] = mapped_column(Text)
    run_id: Mapped[Optional[str]] = mapped_column(Text)
    message: Mapped[Optional[str]] = mapped_column(Text)
    error: Mapped[Optional[str]] = mapped_column(Text)
    started_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    completed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    batch: Mapped['AdminSimulationGenerationBatches'] = relationship('AdminSimulationGenerationBatches', back_populates='admin_simulation_generation_items')
    template: Mapped[Optional['ReadyMadeWorkSimulations']] = relationship('ReadyMadeWorkSimulations', back_populates='admin_simulation_generation_items')


class Classes(Base):
    __tablename__ = 'classes'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='classes_organization_id_fkey'),
        ForeignKeyConstraint(['teacher_id'], ['users.id'], ondelete='RESTRICT', onupdate='CASCADE', name='classes_teacher_id_fkey'),
        PrimaryKeyConstraint('id', name='classes_pkey'),
        Index('classes_organization_id_idx', 'organization_id'),
        Index('classes_teacher_id_idx', 'teacher_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    teacher_id: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('true'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    grade: Mapped[Optional[int]] = mapped_column(Integer)
    starts_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='classes')
    teacher: Mapped['Users'] = relationship('Users', back_populates='classes')
    class_announcements: Mapped[list['ClassAnnouncements']] = relationship('ClassAnnouncements', back_populates='class_')
    class_curricula: Mapped[list['ClassCurricula']] = relationship('ClassCurricula', back_populates='class_')
    class_enrollments: Mapped[list['ClassEnrollments']] = relationship('ClassEnrollments', back_populates='class_')
    class_invite_codes: Mapped[list['ClassInviteCodes']] = relationship('ClassInviteCodes', back_populates='class_')
    peer_review_assignments: Mapped[list['PeerReviewAssignments']] = relationship('PeerReviewAssignments', back_populates='class_')
    student_lesson_progress: Mapped[list['StudentLessonProgress']] = relationship('StudentLessonProgress', back_populates='class_')
    student_quiz_submissions: Mapped[list['StudentQuizSubmissions']] = relationship('StudentQuizSubmissions', back_populates='class_')
    student_test_submissions: Mapped[list['StudentTestSubmissions']] = relationship('StudentTestSubmissions', back_populates='class_')


class CreditPools(Base):
    __tablename__ = 'credit_pools'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='credit_pools_organization_id_fkey'),
        PrimaryKeyConstraint('id', name='credit_pools_pkey'),
        Index('credit_pools_organization_id_key', 'organization_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    credits_used: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    bonus_credits: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    overdraft_policy: Mapped[Overdraftpolicy] = mapped_column(Enum(Overdraftpolicy, values_callable=lambda cls: [member.value for member in cls], name='OverdraftPolicy'), nullable=False, server_default=text('\'SOFT\'::"OverdraftPolicy"'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    credits_total: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))

    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='credit_pools')


class CurriculumDocUpdates(Base):
    __tablename__ = 'curriculum_doc_updates'
    __table_args__ = (
        ForeignKeyConstraint(['branch_id'], ['curriculum_doc_branches.id'], ondelete='SET NULL', onupdate='CASCADE', name='curriculum_doc_updates_branch_id_fkey'),
        ForeignKeyConstraint(['doc_id'], ['curriculum_docs.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_doc_updates_doc_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_doc_updates_pkey'),
        Index('curriculum_doc_updates_doc_id_branch_id_created_at_idx', 'doc_id', 'branch_id', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    doc_id: Mapped[str] = mapped_column(Text, nullable=False)
    update: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    kind: Mapped[Updatekind] = mapped_column(Enum(Updatekind, values_callable=lambda cls: [member.value for member in cls], name='UpdateKind'), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(precision=3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    branch_id: Mapped[Optional[str]] = mapped_column(Text)
    author_id: Mapped[Optional[str]] = mapped_column(Text)
    summary: Mapped[Optional[str]] = mapped_column(Text)

    branch: Mapped[Optional['CurriculumDocBranches']] = relationship('CurriculumDocBranches', back_populates='curriculum_doc_updates')
    doc: Mapped['CurriculumDocs'] = relationship('CurriculumDocs', back_populates='curriculum_doc_updates')


class CurriculumWeeks(Base):
    __tablename__ = 'curriculum_weeks'
    __table_args__ = (
        ForeignKeyConstraint(['unit_id'], ['curriculum_units.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_weeks_unit_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_weeks_pkey'),
        Index('curriculum_weeks_unit_id_order_key', 'unit_id', 'order', unique=True),
        Index('curriculum_weeks_unit_id_week_number_key', 'unit_id', 'week_number', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    unit_id: Mapped[str] = mapped_column(Text, nullable=False)
    week_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)

    unit: Mapped['CurriculumUnits'] = relationship('CurriculumUnits', back_populates='curriculum_weeks')
    curriculum_lessons: Mapped[list['CurriculumLessons']] = relationship('CurriculumLessons', back_populates='week')
    curriculum_quizzes: Mapped[list['CurriculumQuizzes']] = relationship('CurriculumQuizzes', back_populates='week')
    curriculum_tests: Mapped[list['CurriculumTests']] = relationship('CurriculumTests', back_populates='week')
    class_curriculum_weeks: Mapped[list['ClassCurriculumWeeks']] = relationship('ClassCurriculumWeeks', back_populates='source_week')


class CvAnalysisSessions(Base):
    __tablename__ = 'cv_analysis_sessions'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='cv_analysis_sessions_organization_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='cv_analysis_sessions_user_id_fkey'),
        PrimaryKeyConstraint('id', name='cv_analysis_sessions_pkey'),
        Index('cv_analysis_sessions_organization_id_idx', 'organization_id'),
        Index('cv_analysis_sessions_user_id_organization_id_pdf_hash_targe_idx', 'user_id', 'organization_id', 'pdf_hash', 'target_role', 'target_focus', 'status')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    file_url: Mapped[str] = mapped_column(Text, nullable=False)
    file_name: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'pending'::text"))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    file_size: Mapped[Optional[int]] = mapped_column(Integer)
    completed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    pdf_hash: Mapped[Optional[str]] = mapped_column(Text)
    target_role: Mapped[Optional[str]] = mapped_column(Text)
    target_focus: Mapped[Optional[str]] = mapped_column(Text)

    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='cv_analysis_sessions')
    user: Mapped['Users'] = relationship('Users', back_populates='cv_analysis_sessions')
    cv_analysis_data: Mapped[list['CvAnalysisData']] = relationship('CvAnalysisData', back_populates='session')


class InterviewSessions(Base):
    __tablename__ = 'interview_sessions'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='SET NULL', onupdate='CASCADE', name='interview_sessions_organization_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='interview_sessions_user_id_fkey'),
        PrimaryKeyConstraint('id', name='interview_sessions_pkey'),
        Index('interview_sessions_conversation_id_idx', 'conversation_id'),
        Index('interview_sessions_organization_id_idx', 'organization_id'),
        Index('interview_sessions_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[Interviewstatus] = mapped_column(Enum(Interviewstatus, values_callable=lambda cls: [member.value for member in cls], name='InterviewStatus'), nullable=False, server_default=text('\'created\'::"InterviewStatus"'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    agent_id: Mapped[Optional[str]] = mapped_column(Text)
    conversation_id: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)
    started_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    ended_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    organization: Mapped[Optional['Organizations']] = relationship('Organizations', back_populates='interview_sessions')
    user: Mapped['Users'] = relationship('Users', back_populates='interview_sessions')
    interview_session_scores: Mapped[list['InterviewSessionScores']] = relationship('InterviewSessionScores', back_populates='session')
    interview_transcripts: Mapped[list['InterviewTranscripts']] = relationship('InterviewTranscripts', back_populates='session')
    interview_webhook_events: Mapped[list['InterviewWebhookEvents']] = relationship('InterviewWebhookEvents', back_populates='session')


class OrgCurriculumSubscriptions(Base):
    __tablename__ = 'org_curriculum_subscriptions'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='org_curriculum_subscriptions_organization_id_fkey'),
        ForeignKeyConstraint(['template_id'], ['curriculum_templates.id'], ondelete='CASCADE', onupdate='CASCADE', name='org_curriculum_subscriptions_template_id_fkey'),
        PrimaryKeyConstraint('id', name='org_curriculum_subscriptions_pkey'),
        Index('org_curriculum_subscriptions_organization_id_idx', 'organization_id'),
        Index('org_curriculum_subscriptions_organization_id_template_id_key', 'organization_id', 'template_id', unique=True),
        Index('org_curriculum_subscriptions_template_id_idx', 'template_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    template_id: Mapped[str] = mapped_column(Text, nullable=False)
    subscribed_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))

    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='org_curriculum_subscriptions')
    template: Mapped['CurriculumTemplates'] = relationship('CurriculumTemplates', back_populates='org_curriculum_subscriptions')


class OrganizationMembers(Base):
    __tablename__ = 'organization_members'
    __table_args__ = (
        ForeignKeyConstraint(['invited_by_user_id'], ['users.id'], ondelete='SET NULL', onupdate='CASCADE', name='organization_members_invited_by_user_id_fkey'),
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='organization_members_organization_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='organization_members_user_id_fkey'),
        PrimaryKeyConstraint('id', name='organization_members_pkey'),
        Index('organization_members_organization_id_invited_email_key', 'organization_id', 'invited_email', unique=True),
        Index('organization_members_organization_id_user_id_key', 'organization_id', 'user_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[Organizationmemberstatus] = mapped_column(Enum(Organizationmemberstatus, values_callable=lambda cls: [member.value for member in cls], name='OrganizationMemberStatus'), nullable=False, server_default=text('\'ACTIVE\'::"OrganizationMemberStatus"'))
    suspended: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    role: Mapped[Organizationmemberrole] = mapped_column(Enum(Organizationmemberrole, values_callable=lambda cls: [member.value for member in cls], name='OrganizationMemberRole'), nullable=False, server_default=text('\'STUDENT\'::"OrganizationMemberRole"'))
    provisioned_by: Mapped[Provisionsource] = mapped_column(Enum(Provisionsource, values_callable=lambda cls: [member.value for member in cls], name='ProvisionSource'), nullable=False, server_default=text('\'MANUAL\'::"ProvisionSource"'))
    sso_role_override: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    is_idd: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    joined_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    invited_email: Mapped[Optional[str]] = mapped_column(Text)
    daily_session_limits_override: Mapped[Optional[dict]] = mapped_column(JSONB)
    fractional_units: Mapped[Optional[dict]] = mapped_column(JSONB)
    max_concurrent_sessions_override: Mapped[Optional[int]] = mapped_column(Integer)
    invited_by_user_id: Mapped[Optional[str]] = mapped_column(Text)

    invited_by_user: Mapped[Optional['Users']] = relationship('Users', foreign_keys=[invited_by_user_id], back_populates='organization_members_invited_by_user')
    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='organization_members')
    user: Mapped[Optional['Users']] = relationship('Users', foreign_keys=[user_id], back_populates='organization_members_user')
    credit_transactions: Mapped[list['CreditTransactions']] = relationship('CreditTransactions', back_populates='member')


class ReadyMadeWorkSimulationOrgAccess(Base):
    __tablename__ = 'ready_made_work_simulation_org_access'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='ready_made_work_simulation_org_access_organization_id_fkey'),
        ForeignKeyConstraint(['ready_made_id'], ['ready_made_work_simulations.id'], ondelete='CASCADE', onupdate='CASCADE', name='ready_made_work_simulation_org_access_ready_made_id_fkey'),
        PrimaryKeyConstraint('id', name='ready_made_work_simulation_org_access_pkey'),
        Index('ready_made_work_simulation_org_access_organization_id_idx', 'organization_id'),
        Index('ready_made_work_simulation_org_access_ready_made_id_organiz_key', 'ready_made_id', 'organization_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    ready_made_id: Mapped[str] = mapped_column(Text, nullable=False)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)

    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='ready_made_work_simulation_org_access')
    ready_made: Mapped['ReadyMadeWorkSimulations'] = relationship('ReadyMadeWorkSimulations', back_populates='ready_made_work_simulation_org_access')


class RefreshTokens(Base):
    __tablename__ = 'refresh_tokens'
    __table_args__ = (
        ForeignKeyConstraint(['sso_identity_id'], ['sso_identities.id'], ondelete='SET NULL', onupdate='CASCADE', name='refresh_tokens_sso_identity_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='refresh_tokens_user_id_fkey'),
        PrimaryKeyConstraint('id', name='refresh_tokens_pkey'),
        Index('refresh_tokens_expires_at_idx', 'expires_at'),
        Index('refresh_tokens_family_id_idx', 'family_id'),
        Index('refresh_tokens_token_hash_key', 'token_hash', unique=True),
        Index('refresh_tokens_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    token_hash: Mapped[str] = mapped_column(Text, nullable=False)
    family_id: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    sso_identity_id: Mapped[Optional[str]] = mapped_column(Text)
    user_agent: Mapped[Optional[str]] = mapped_column(Text)
    ip_address: Mapped[Optional[str]] = mapped_column(Text)
    revoked_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    revoked_reason: Mapped[Optional[str]] = mapped_column(Text)

    sso_identity: Mapped[Optional['SsoIdentities']] = relationship('SsoIdentities', back_populates='refresh_tokens')
    user: Mapped['Users'] = relationship('Users', back_populates='refresh_tokens')


class SimulationSessions(Base):
    __tablename__ = 'simulation_sessions'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_sessions_organization_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_sessions_user_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_sessions_pkey'),
        Index('simulation_sessions_organization_id_idx', 'organization_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    cluster: Mapped[Optional[str]] = mapped_column(Text)
    role: Mapped[Optional[str]] = mapped_column(Text)
    name: Mapped[Optional[str]] = mapped_column(Text)
    description: Mapped[Optional[str]] = mapped_column(Text)
    goal: Mapped[Optional[str]] = mapped_column(Text)
    overall_score: Mapped[Optional[float]] = mapped_column(Double(53))

    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='simulation_sessions')
    user: Mapped['Users'] = relationship('Users', back_populates='simulation_sessions')
    simulation_generation_jobs: Mapped[list['SimulationGenerationJobs']] = relationship('SimulationGenerationJobs', back_populates='session')
    simulation_tasks: Mapped[list['SimulationTasks']] = relationship('SimulationTasks', back_populates='session')


class SimulationWorkflowRunAccess(Base):
    __tablename__ = 'simulation_workflow_run_access'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='SET NULL', onupdate='CASCADE', name='simulation_workflow_run_access_organization_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='SET NULL', onupdate='CASCADE', name='simulation_workflow_run_access_user_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_workflow_run_access_pkey'),
        Index('simulation_workflow_run_access_organization_id_idx', 'organization_id'),
        Index('simulation_workflow_run_access_resource_type_resource_id_idx', 'resource_type', 'resource_id'),
        Index('simulation_workflow_run_access_user_id_idx', 'user_id'),
        Index('simulation_workflow_run_access_workflow_id_run_id_key', 'workflow_id', 'run_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    workflow_id: Mapped[str] = mapped_column(Text, nullable=False)
    run_id: Mapped[str] = mapped_column(Text, nullable=False)
    workflow_name: Mapped[str] = mapped_column(Text, nullable=False)
    resource_type: Mapped[Simulationworkflowresourcetype] = mapped_column(Enum(Simulationworkflowresourcetype, values_callable=lambda cls: [member.value for member in cls], name='SimulationWorkflowResourceType'), nullable=False)
    resource_id: Mapped[str] = mapped_column(Text, nullable=False)
    ownership_scope: Mapped[Simulationownershipscope] = mapped_column(Enum(Simulationownershipscope, values_callable=lambda cls: [member.value for member in cls], name='SimulationOwnershipScope'), nullable=False, server_default=text('\'tenant\'::"SimulationOwnershipScope"'))
    visibility_scope: Mapped[Simulationvisibilityscope] = mapped_column(Enum(Simulationvisibilityscope, values_callable=lambda cls: [member.value for member in cls], name='SimulationVisibilityScope'), nullable=False, server_default=text('\'individual\'::"SimulationVisibilityScope"'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    organization_id: Mapped[Optional[str]] = mapped_column(Text)

    organization: Mapped[Optional['Organizations']] = relationship('Organizations', back_populates='simulation_workflow_run_access')
    user: Mapped[Optional['Users']] = relationship('Users', back_populates='simulation_workflow_run_access')


class SpeechCoachSessions(Base):
    __tablename__ = 'speech_coach_sessions'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='speech_coach_sessions_organization_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='speech_coach_sessions_user_id_fkey'),
        PrimaryKeyConstraint('id', name='speech_coach_sessions_pkey'),
        Index('speech_coach_sessions_organization_id_idx', 'organization_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    started: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    presentation_mode: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    ended_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    audio_file_url: Mapped[Optional[str]] = mapped_column(Text)
    audio_file_key: Mapped[Optional[str]] = mapped_column(Text)
    transcript_file_url: Mapped[Optional[str]] = mapped_column(Text)
    transcript_file_key: Mapped[Optional[str]] = mapped_column(Text)
    script: Mapped[Optional[str]] = mapped_column(Text)
    cluster: Mapped[Optional[str]] = mapped_column(Text)
    job_role: Mapped[Optional[str]] = mapped_column(Text)
    transcript: Mapped[Optional[str]] = mapped_column(Text)
    duration: Mapped[Optional[int]] = mapped_column(Integer)
    title: Mapped[Optional[str]] = mapped_column(Text)
    summary: Mapped[Optional[str]] = mapped_column(Text)
    audio_format: Mapped[Optional[str]] = mapped_column(Text)
    audio_size: Mapped[Optional[int]] = mapped_column(Integer)
    sample_rate: Mapped[Optional[int]] = mapped_column(Integer)
    slide_file_key: Mapped[Optional[str]] = mapped_column(Text)
    slide_timestamps: Mapped[Optional[dict]] = mapped_column(JSONB)

    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='speech_coach_sessions')
    user: Mapped['Users'] = relationship('Users', back_populates='speech_coach_sessions')
    speech_coach_analysis_data: Mapped[list['SpeechCoachAnalysisData']] = relationship('SpeechCoachAnalysisData', back_populates='session')
    speech_coach_session_transcripts: Mapped[list['SpeechCoachSessionTranscripts']] = relationship('SpeechCoachSessionTranscripts', back_populates='session')


class SsoConfigs(Base):
    __tablename__ = 'sso_configs'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='sso_configs_organization_id_fkey'),
        PrimaryKeyConstraint('id', name='sso_configs_pkey'),
        Index('sso_configs_organization_id_provider_key', 'organization_id', 'provider', unique=True),
        Index('sso_configs_primary_domain_idx', 'primary_domain')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    provider: Mapped[Ssoprovider] = mapped_column(Enum(Ssoprovider, values_callable=lambda cls: [member.value for member in cls], name='SsoProvider'), nullable=False)
    protocol: Mapped[Ssoprotocol] = mapped_column(Enum(Ssoprotocol, values_callable=lambda cls: [member.value for member in cls], name='SsoProtocol'), nullable=False)
    provisioning_mode: Mapped[Provisioningmode] = mapped_column(Enum(Provisioningmode, values_callable=lambda cls: [member.value for member in cls], name='ProvisioningMode'), nullable=False)
    password_fallback: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('true'))
    default_role: Mapped[Organizationmemberrole] = mapped_column(Enum(Organizationmemberrole, values_callable=lambda cls: [member.value for member in cls], name='OrganizationMemberRole'), nullable=False, server_default=text('\'STUDENT\'::"OrganizationMemberRole"'))
    session_ttl_hours: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('24'))
    enforce_sso: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    client_id: Mapped[Optional[str]] = mapped_column(Text)
    client_secret: Mapped[Optional[str]] = mapped_column(Text)
    issuer_url: Mapped[Optional[str]] = mapped_column(Text)
    idp_entity_id: Mapped[Optional[str]] = mapped_column(Text)
    idp_sso_url: Mapped[Optional[str]] = mapped_column(Text)
    idp_slo_url: Mapped[Optional[str]] = mapped_column(Text)
    idp_metadata_url: Mapped[Optional[str]] = mapped_column(Text)
    verified_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    break_glass_active_until: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    break_glass_activated_by: Mapped[Optional[str]] = mapped_column(Text)
    oidc_config: Mapped[Optional[str]] = mapped_column(Text)
    saml_config: Mapped[Optional[str]] = mapped_column(Text)
    created_by_user_id: Mapped[Optional[str]] = mapped_column(Text)
    primary_domain: Mapped[Optional[str]] = mapped_column(Text)

    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='sso_configs')
    sso_certificates: Mapped[list['SsoCertificates']] = relationship('SsoCertificates', back_populates='sso_config')
    sso_domains: Mapped[list['SsoDomains']] = relationship('SsoDomains', back_populates='sso_config')
    sso_role_mappings: Mapped[list['SsoRoleMappings']] = relationship('SsoRoleMappings', back_populates='sso_config')


class UsageAlerts(Base):
    __tablename__ = 'usage_alerts'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='RESTRICT', onupdate='CASCADE', name='usage_alerts_organization_id_fkey'),
        PrimaryKeyConstraint('id', name='usage_alerts_pkey'),
        Index('usage_alerts_organization_id_alert_type_idx', 'organization_id', 'alert_type'),
        Index('usage_alerts_organization_id_status_idx', 'organization_id', 'status')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    alert_type: Mapped[AlertType] = mapped_column(Enum(AlertType, values_callable=lambda cls: [member.value for member in cls], name='alert_type'), nullable=False)
    severity: Mapped[AlertSeverity] = mapped_column(Enum(AlertSeverity, values_callable=lambda cls: [member.value for member in cls], name='alert_severity'), nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[AlertStatus] = mapped_column(Enum(AlertStatus, values_callable=lambda cls: [member.value for member in cls], name='alert_status'), nullable=False, server_default=text("'ACTIVE'::alert_status"))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)
    dismissed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    dismissed_by: Mapped[Optional[str]] = mapped_column(Text)
    resolved_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='usage_alerts')


class UserInvites(Base):
    __tablename__ = 'user_invites'
    __table_args__ = (
        ForeignKeyConstraint(['created_by_user_id'], ['users.id'], ondelete='SET NULL', onupdate='CASCADE', name='user_invites_created_by_user_id_fkey'),
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='user_invites_organization_id_fkey'),
        ForeignKeyConstraint(['revoked_by_user_id'], ['users.id'], ondelete='SET NULL', onupdate='CASCADE', name='user_invites_revoked_by_user_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='SET NULL', onupdate='CASCADE', name='user_invites_user_id_fkey'),
        PrimaryKeyConstraint('id', name='user_invites_pkey'),
        Index('user_invites_token_key', 'token', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    token: Mapped[str] = mapped_column(Text, nullable=False)
    email: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    is_idd: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    redeemed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    user_id: Mapped[Optional[str]] = mapped_column(Text)
    revoked_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    admin_role: Mapped[Optional[Adminrole]] = mapped_column(Enum(Adminrole, values_callable=lambda cls: [member.value for member in cls], name='AdminRole'))
    created_by_user_id: Mapped[Optional[str]] = mapped_column(Text)
    revoked_by_user_id: Mapped[Optional[str]] = mapped_column(Text)

    created_by_user: Mapped[Optional['Users']] = relationship('Users', foreign_keys=[created_by_user_id], back_populates='user_invites_created_by_user')
    organization: Mapped[Optional['Organizations']] = relationship('Organizations', back_populates='user_invites')
    revoked_by_user: Mapped[Optional['Users']] = relationship('Users', foreign_keys=[revoked_by_user_id], back_populates='user_invites_revoked_by_user')
    user: Mapped[Optional['Users']] = relationship('Users', foreign_keys=[user_id], back_populates='user_invites_user')


class ClassAnnouncements(Base):
    __tablename__ = 'class_announcements'
    __table_args__ = (
        ForeignKeyConstraint(['author_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_announcements_author_id_fkey'),
        ForeignKeyConstraint(['class_id'], ['classes.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_announcements_class_id_fkey'),
        PrimaryKeyConstraint('id', name='class_announcements_pkey'),
        Index('class_announcements_author_id_idx', 'author_id'),
        Index('class_announcements_class_id_idx', 'class_id'),
        Index('class_announcements_class_id_is_pinned_created_at_idx', 'class_id', 'is_pinned', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    class_id: Mapped[str] = mapped_column(Text, nullable=False)
    author_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    is_pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)

    author: Mapped['Users'] = relationship('Users', back_populates='class_announcements')
    class_: Mapped['Classes'] = relationship('Classes', back_populates='class_announcements')


class ClassCurricula(Base):
    __tablename__ = 'class_curricula'
    __table_args__ = (
        ForeignKeyConstraint(['class_id'], ['classes.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_curricula_class_id_fkey'),
        ForeignKeyConstraint(['template_id'], ['curriculum_templates.id'], ondelete='RESTRICT', onupdate='CASCADE', name='class_curricula_template_id_fkey'),
        PrimaryKeyConstraint('id', name='class_curricula_pkey'),
        Index('class_curricula_class_id_key', 'class_id', unique=True),
        Index('class_curricula_template_id_idx', 'template_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    class_id: Mapped[str] = mapped_column(Text, nullable=False)
    template_id: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('true'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)

    class_: Mapped['Classes'] = relationship('Classes', back_populates='class_curricula')
    template: Mapped['CurriculumTemplates'] = relationship('CurriculumTemplates', back_populates='class_curricula')
    class_curriculum_units: Mapped[list['ClassCurriculumUnits']] = relationship('ClassCurriculumUnits', back_populates='class_curriculum')


class ClassEnrollments(Base):
    __tablename__ = 'class_enrollments'
    __table_args__ = (
        ForeignKeyConstraint(['class_id'], ['classes.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_enrollments_class_id_fkey'),
        ForeignKeyConstraint(['student_id'], ['users.id'], ondelete='RESTRICT', onupdate='CASCADE', name='class_enrollments_student_id_fkey'),
        PrimaryKeyConstraint('id', name='class_enrollments_pkey'),
        Index('class_enrollments_class_id_student_id_key', 'class_id', 'student_id', unique=True),
        Index('class_enrollments_student_id_idx', 'student_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    class_id: Mapped[str] = mapped_column(Text, nullable=False)
    student_id: Mapped[str] = mapped_column(Text, nullable=False)
    enrolled_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('true'))

    class_: Mapped['Classes'] = relationship('Classes', back_populates='class_enrollments')
    student: Mapped['Users'] = relationship('Users', back_populates='class_enrollments')


class ClassInviteCodes(Base):
    __tablename__ = 'class_invite_codes'
    __table_args__ = (
        ForeignKeyConstraint(['class_id'], ['classes.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_invite_codes_class_id_fkey'),
        PrimaryKeyConstraint('id', name='class_invite_codes_pkey'),
        Index('class_invite_codes_class_id_idx', 'class_id'),
        Index('class_invite_codes_code_key', 'code', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    class_id: Mapped[str] = mapped_column(Text, nullable=False)
    code: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('true'))
    used_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    expires_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    max_uses: Mapped[Optional[int]] = mapped_column(Integer)

    class_: Mapped['Classes'] = relationship('Classes', back_populates='class_invite_codes')


class CreditTransactions(Base):
    __tablename__ = 'credit_transactions'
    __table_args__ = (
        ForeignKeyConstraint(['member_id'], ['organization_members.id'], ondelete='SET NULL', onupdate='CASCADE', name='credit_transactions_member_id_fkey'),
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='SET NULL', onupdate='CASCADE', name='credit_transactions_organization_id_fkey'),
        ForeignKeyConstraint(['wallet_id'], ['credit_wallets.id'], ondelete='CASCADE', onupdate='CASCADE', name='credit_transactions_wallet_id_fkey'),
        PrimaryKeyConstraint('id', name='credit_transactions_pkey'),
        Index('credit_transactions_member_id_created_at_idx', 'member_id', 'created_at'),
        Index('credit_transactions_organization_id_created_at_idx', 'organization_id', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    transaction_type: Mapped[Credittransactiontype] = mapped_column(Enum(Credittransactiontype, values_callable=lambda cls: [member.value for member in cls], name='CreditTransactionType'), nullable=False)
    feature: Mapped[str] = mapped_column(Text, nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    wallet_id: Mapped[Optional[str]] = mapped_column(Text)
    description: Mapped[Optional[str]] = mapped_column(Text)
    metadata_: Mapped[Optional[dict]] = mapped_column('metadata', JSONB)
    member_id: Mapped[Optional[str]] = mapped_column(Text)
    organization_id: Mapped[Optional[str]] = mapped_column(Text)
    pool_snapshot: Mapped[Optional[int]] = mapped_column(Integer)

    member: Mapped[Optional['OrganizationMembers']] = relationship('OrganizationMembers', back_populates='credit_transactions')
    organization: Mapped[Optional['Organizations']] = relationship('Organizations', back_populates='credit_transactions')
    wallet: Mapped[Optional['CreditWallets']] = relationship('CreditWallets', back_populates='credit_transactions')


class CurriculumLessons(Base):
    __tablename__ = 'curriculum_lessons'
    __table_args__ = (
        ForeignKeyConstraint(['teks_standard_id'], ['teks_standards.id'], ondelete='SET NULL', onupdate='CASCADE', name='curriculum_lessons_teks_standard_id_fkey'),
        ForeignKeyConstraint(['week_id'], ['curriculum_weeks.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_lessons_week_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_lessons_pkey'),
        Index('curriculum_lessons_doc_id_key', 'doc_id', unique=True),
        Index('curriculum_lessons_week_id_order_grade_version_key', 'week_id', 'order', 'grade', 'version', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    week_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('50'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    grade: Mapped[int] = mapped_column(Integer, nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    is_edited: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    video_duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    objective: Mapped[Optional[str]] = mapped_column(Text)
    tool_activity_config: Mapped[Optional[dict]] = mapped_column(JSONB)
    reflection_prompt: Mapped[Optional[str]] = mapped_column(Text)
    vocabulary: Mapped[Optional[list[str]]] = mapped_column(ARRAY(Text()))
    teks_code: Mapped[Optional[str]] = mapped_column(Text)
    teks_objective: Mapped[Optional[str]] = mapped_column(Text)
    teks_standard_id: Mapped[Optional[str]] = mapped_column(Text)
    archived_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    doc_id: Mapped[Optional[str]] = mapped_column(Text)

    teks_standard: Mapped[Optional['TeksStandards']] = relationship('TeksStandards', back_populates='curriculum_lessons')
    week: Mapped['CurriculumWeeks'] = relationship('CurriculumWeeks', back_populates='curriculum_lessons')
    lesson_video_blocks: Mapped[list['LessonVideoBlocks']] = relationship('LessonVideoBlocks', back_populates='lesson')
    class_curriculum_lessons: Mapped[list['ClassCurriculumLessons']] = relationship('ClassCurriculumLessons', back_populates='source_lesson')


class CurriculumQuizzes(Base):
    __tablename__ = 'curriculum_quizzes'
    __table_args__ = (
        ForeignKeyConstraint(['week_id'], ['curriculum_weeks.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_quizzes_week_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_quizzes_pkey'),
        Index('curriculum_quizzes_week_id_version_grade_key', 'week_id', 'version', 'grade', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    week_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('true'))
    version: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    grade: Mapped[int] = mapped_column(Integer, nullable=False)
    archived_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    week: Mapped['CurriculumWeeks'] = relationship('CurriculumWeeks', back_populates='curriculum_quizzes')
    curriculum_questions: Mapped[list['CurriculumQuestions']] = relationship('CurriculumQuestions', back_populates='quiz')
    class_curriculum_quizzes: Mapped[list['ClassCurriculumQuizzes']] = relationship('ClassCurriculumQuizzes', back_populates='source_quiz')


class CurriculumTests(Base):
    __tablename__ = 'curriculum_tests'
    __table_args__ = (
        ForeignKeyConstraint(['week_id'], ['curriculum_weeks.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_tests_week_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_tests_pkey'),
        Index('curriculum_tests_week_id_version_grade_key', 'week_id', 'version', 'grade', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    week_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    question_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('20'))
    passing_score: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('70'))
    max_attempts: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('3'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('true'))
    version: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    grade: Mapped[int] = mapped_column(Integer, nullable=False)
    archived_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    time_limit_minutes: Mapped[Optional[int]] = mapped_column(Integer)

    week: Mapped['CurriculumWeeks'] = relationship('CurriculumWeeks', back_populates='curriculum_tests')
    curriculum_questions: Mapped[list['CurriculumQuestions']] = relationship('CurriculumQuestions', back_populates='test')
    class_curriculum_tests: Mapped[list['ClassCurriculumTests']] = relationship('ClassCurriculumTests', back_populates='source_test')


class CvAnalysisData(Base):
    __tablename__ = 'cv_analysis_data'
    __table_args__ = (
        ForeignKeyConstraint(['session_id'], ['cv_analysis_sessions.id'], ondelete='CASCADE', onupdate='CASCADE', name='cv_analysis_data_session_id_fkey'),
        PrimaryKeyConstraint('id', name='cv_analysis_data_pkey'),
        Index('cv_analysis_data_session_id_key', 'session_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    analysis_data: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    overall_score: Mapped[Optional[float]] = mapped_column(Double(53))
    progress_stage: Mapped[Optional[str]] = mapped_column(Text)
    progress_percent: Mapped[Optional[float]] = mapped_column(Double(53))

    session: Mapped['CvAnalysisSessions'] = relationship('CvAnalysisSessions', back_populates='cv_analysis_data')


class InterviewSessionScores(Base):
    __tablename__ = 'interview_session_scores'
    __table_args__ = (
        ForeignKeyConstraint(['session_id'], ['interview_sessions.id'], ondelete='CASCADE', onupdate='CASCADE', name='interview_session_scores_session_id_fkey'),
        PrimaryKeyConstraint('id', name='interview_session_scores_pkey'),
        Index('interview_session_scores_conversation_id_idx', 'conversation_id'),
        Index('interview_session_scores_session_id_created_at_idx', 'session_id', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    conversation_id: Mapped[Optional[str]] = mapped_column(Text)
    agent_id: Mapped[Optional[str]] = mapped_column(Text)
    content_score: Mapped[Optional[float]] = mapped_column(Double(53))
    content_comments: Mapped[Optional[str]] = mapped_column(Text)
    technical_depth_score: Mapped[Optional[float]] = mapped_column(Double(53))
    technical_depth_comments: Mapped[Optional[str]] = mapped_column(Text)
    behavioral_structure_score: Mapped[Optional[float]] = mapped_column(Double(53))
    behavioral_structure_comments: Mapped[Optional[str]] = mapped_column(Text)
    seniority_signal_score: Mapped[Optional[float]] = mapped_column(Double(53))
    seniority_signal_comments: Mapped[Optional[str]] = mapped_column(Text)
    conciseness_score: Mapped[Optional[float]] = mapped_column(Double(53))
    conciseness_comments: Mapped[Optional[str]] = mapped_column(Text)
    relevance_score: Mapped[Optional[float]] = mapped_column(Double(53))
    relevance_comments: Mapped[Optional[str]] = mapped_column(Text)
    communication_clarity_score: Mapped[Optional[float]] = mapped_column(Double(53))
    communication_clarity_comments: Mapped[Optional[str]] = mapped_column(Text)
    confidence_tone_score: Mapped[Optional[float]] = mapped_column(Double(53))
    confidence_tone_comments: Mapped[Optional[str]] = mapped_column(Text)

    session: Mapped['InterviewSessions'] = relationship('InterviewSessions', back_populates='interview_session_scores')


class InterviewTranscripts(Base):
    __tablename__ = 'interview_transcripts'
    __table_args__ = (
        ForeignKeyConstraint(['session_id'], ['interview_sessions.id'], ondelete='CASCADE', onupdate='CASCADE', name='interview_transcripts_session_id_fkey'),
        PrimaryKeyConstraint('id', name='interview_transcripts_pkey'),
        Index('interview_transcripts_session_id_created_at_idx', 'session_id', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[Interviewrole] = mapped_column(Enum(Interviewrole, values_callable=lambda cls: [member.value for member in cls], name='InterviewRole'), nullable=False)
    text_: Mapped[str] = mapped_column('text', Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    offset_ms: Mapped[Optional[int]] = mapped_column(Integer)
    turn: Mapped[Optional[int]] = mapped_column(Integer)

    session: Mapped['InterviewSessions'] = relationship('InterviewSessions', back_populates='interview_transcripts')


class InterviewWebhookEvents(Base):
    __tablename__ = 'interview_webhook_events'
    __table_args__ = (
        ForeignKeyConstraint(['session_id'], ['interview_sessions.id'], ondelete='CASCADE', onupdate='CASCADE', name='interview_webhook_events_session_id_fkey'),
        PrimaryKeyConstraint('id', name='interview_webhook_events_pkey'),
        Index('interview_webhook_events_session_id_created_at_idx', 'session_id', 'created_at')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    payload: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))

    session: Mapped['InterviewSessions'] = relationship('InterviewSessions', back_populates='interview_webhook_events')


class SimulationGenerationJobs(Base):
    __tablename__ = 'simulation_generation_jobs'
    __table_args__ = (
        ForeignKeyConstraint(['session_id'], ['simulation_sessions.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_generation_jobs_session_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_generation_jobs_user_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_generation_jobs_pkey'),
        Index('simulation_generation_jobs_session_id_key', 'session_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    phase: Mapped[Simulationjobphase] = mapped_column(Enum(Simulationjobphase, values_callable=lambda cls: [member.value for member in cls], name='SimulationJobPhase'), nullable=False, server_default=text('\'idle\'::"SimulationJobPhase"'))
    status: Mapped[Simulationjobstatus] = mapped_column(Enum(Simulationjobstatus, values_callable=lambda cls: [member.value for member in cls], name='SimulationJobStatus'), nullable=False, server_default=text('\'idle\'::"SimulationJobStatus"'))
    attempt: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    state: Mapped[dict] = mapped_column(JSONB, nullable=False)
    references: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    message: Mapped[Optional[str]] = mapped_column(Text)
    error: Mapped[Optional[str]] = mapped_column(Text)
    completed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    completion_email_sent_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    completion_email_error: Mapped[Optional[str]] = mapped_column(Text)

    session: Mapped['SimulationSessions'] = relationship('SimulationSessions', back_populates='simulation_generation_jobs')
    user: Mapped['Users'] = relationship('Users', back_populates='simulation_generation_jobs')


class SimulationTasks(Base):
    __tablename__ = 'simulation_tasks'
    __table_args__ = (
        ForeignKeyConstraint(['session_id'], ['simulation_sessions.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_tasks_session_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_tasks_pkey')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    name: Mapped[Optional[str]] = mapped_column(Text)
    description: Mapped[Optional[str]] = mapped_column(Text)
    goal: Mapped[Optional[str]] = mapped_column(Text)

    session: Mapped['SimulationSessions'] = relationship('SimulationSessions', back_populates='simulation_tasks')
    simulation_scenes: Mapped[list['SimulationScenes']] = relationship('SimulationScenes', back_populates='task')


class SpeechCoachAnalysisData(Base):
    __tablename__ = 'speech_coach_analysis_data'
    __table_args__ = (
        ForeignKeyConstraint(['session_id'], ['speech_coach_sessions.id'], ondelete='CASCADE', onupdate='CASCADE', name='speech_coach_analysis_data_session_id_fkey'),
        PrimaryKeyConstraint('id', name='speech_coach_analysis_data_pkey'),
        Index('speech_coach_analysis_data_session_id_key', 'session_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    analysis_data: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    progress_stage: Mapped[Optional[str]] = mapped_column(Text)
    progress_percent: Mapped[Optional[float]] = mapped_column(Double(53))

    session: Mapped['SpeechCoachSessions'] = relationship('SpeechCoachSessions', back_populates='speech_coach_analysis_data')


class SpeechCoachSessionTranscripts(Base):
    __tablename__ = 'speech_coach_session_transcripts'
    __table_args__ = (
        ForeignKeyConstraint(['session_id'], ['speech_coach_sessions.id'], ondelete='CASCADE', onupdate='CASCADE', name='speech_coach_session_transcripts_session_id_fkey'),
        PrimaryKeyConstraint('id', name='speech_coach_session_transcripts_pkey'),
        Index('speech_coach_session_transcripts_session_id_created_at_idx', 'session_id', 'created_at'),
        Index('speech_coach_session_transcripts_session_id_version_key', 'session_id', 'version', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    is_final: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    transcript: Mapped[Optional[str]] = mapped_column(Text)
    transcript_data: Mapped[Optional[dict]] = mapped_column(JSONB)

    session: Mapped['SpeechCoachSessions'] = relationship('SpeechCoachSessions', back_populates='speech_coach_session_transcripts')


class SsoCertificates(Base):
    __tablename__ = 'sso_certificates'
    __table_args__ = (
        ForeignKeyConstraint(['sso_config_id'], ['sso_configs.id'], ondelete='CASCADE', onupdate='CASCADE', name='sso_certificates_sso_config_id_fkey'),
        PrimaryKeyConstraint('id', name='sso_certificates_pkey'),
        Index('sso_certificates_sso_config_id_idx', 'sso_config_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    sso_config_id: Mapped[str] = mapped_column(Text, nullable=False)
    x509_cert: Mapped[str] = mapped_column(Text, nullable=False)
    fingerprint: Mapped[str] = mapped_column(Text, nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('true'))
    expires_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    rotated_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    sso_config: Mapped['SsoConfigs'] = relationship('SsoConfigs', back_populates='sso_certificates')


class SsoDomains(Base):
    __tablename__ = 'sso_domains'
    __table_args__ = (
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='CASCADE', onupdate='CASCADE', name='sso_domains_organization_id_fkey'),
        ForeignKeyConstraint(['sso_config_id'], ['sso_configs.id'], ondelete='CASCADE', onupdate='CASCADE', name='sso_domains_sso_config_id_fkey'),
        PrimaryKeyConstraint('id', name='sso_domains_pkey'),
        Index('sso_domains_domain_key', 'domain', unique=True),
        Index('sso_domains_organization_id_domain_idx', 'organization_id', 'domain'),
        Index('sso_domains_verification_token_key', 'verification_token', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    domain: Mapped[str] = mapped_column(Text, nullable=False)
    sso_config_id: Mapped[str] = mapped_column(Text, nullable=False)
    organization_id: Mapped[str] = mapped_column(Text, nullable=False)
    verification_token: Mapped[str] = mapped_column(Text, nullable=False)
    verification_status: Mapped[Domainstatus] = mapped_column(Enum(Domainstatus, values_callable=lambda cls: [member.value for member in cls], name='DomainStatus'), nullable=False, server_default=text('\'PENDING\'::"DomainStatus"'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    verified_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    last_checked_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    organization: Mapped['Organizations'] = relationship('Organizations', back_populates='sso_domains')
    sso_config: Mapped['SsoConfigs'] = relationship('SsoConfigs', back_populates='sso_domains')


class SsoRoleMappings(Base):
    __tablename__ = 'sso_role_mappings'
    __table_args__ = (
        ForeignKeyConstraint(['sso_config_id'], ['sso_configs.id'], ondelete='CASCADE', onupdate='CASCADE', name='sso_role_mappings_sso_config_id_fkey'),
        PrimaryKeyConstraint('id', name='sso_role_mappings_pkey'),
        Index('sso_role_mappings_sso_config_id_idx', 'sso_config_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    sso_config_id: Mapped[str] = mapped_column(Text, nullable=False)
    attribute: Mapped[str] = mapped_column(Text, nullable=False)
    operator: Mapped[Mappingoperator] = mapped_column(Enum(Mappingoperator, values_callable=lambda cls: [member.value for member in cls], name='MappingOperator'), nullable=False)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[Organizationmemberrole] = mapped_column(Enum(Organizationmemberrole, values_callable=lambda cls: [member.value for member in cls], name='OrganizationMemberRole'), nullable=False)
    priority: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))

    sso_config: Mapped['SsoConfigs'] = relationship('SsoConfigs', back_populates='sso_role_mappings')


class ClassCurriculumUnits(Base):
    __tablename__ = 'class_curriculum_units'
    __table_args__ = (
        ForeignKeyConstraint(['class_curriculum_id'], ['class_curricula.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_curriculum_units_class_curriculum_id_fkey'),
        ForeignKeyConstraint(['source_unit_id'], ['curriculum_units.id'], ondelete='RESTRICT', onupdate='CASCADE', name='class_curriculum_units_source_unit_id_fkey'),
        PrimaryKeyConstraint('id', name='class_curriculum_units_pkey'),
        Index('class_curriculum_units_class_curriculum_id_order_key', 'class_curriculum_id', 'order', unique=True),
        Index('class_curriculum_units_class_curriculum_id_source_unit_id_key', 'class_curriculum_id', 'source_unit_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    class_curriculum_id: Mapped[str] = mapped_column(Text, nullable=False)
    source_unit_id: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    tool_type: Mapped[Optional[Curriculumtooltype]] = mapped_column(Enum(Curriculumtooltype, values_callable=lambda cls: [member.value for member in cls], name='CurriculumToolType'))
    teks_code: Mapped[Optional[str]] = mapped_column(Text)
    teks_description: Mapped[Optional[str]] = mapped_column(Text)

    class_curriculum: Mapped['ClassCurricula'] = relationship('ClassCurricula', back_populates='class_curriculum_units')
    source_unit: Mapped['CurriculumUnits'] = relationship('CurriculumUnits', back_populates='class_curriculum_units')
    class_curriculum_weeks: Mapped[list['ClassCurriculumWeeks']] = relationship('ClassCurriculumWeeks', back_populates='class_unit')


class CurriculumQuestions(Base):
    __tablename__ = 'curriculum_questions'
    __table_args__ = (
        ForeignKeyConstraint(['quiz_id'], ['curriculum_quizzes.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_questions_quiz_id_fkey'),
        ForeignKeyConstraint(['teks_standard_id'], ['teks_standards.id'], ondelete='SET NULL', onupdate='CASCADE', name='curriculum_questions_teks_standard_id_fkey'),
        ForeignKeyConstraint(['test_id'], ['curriculum_tests.id'], ondelete='CASCADE', onupdate='CASCADE', name='curriculum_questions_test_id_fkey'),
        PrimaryKeyConstraint('id', name='curriculum_questions_pkey')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[dict] = mapped_column(JSONB, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    quiz_id: Mapped[Optional[str]] = mapped_column(Text)
    test_id: Mapped[Optional[str]] = mapped_column(Text)
    explanation: Mapped[Optional[str]] = mapped_column(Text)
    teks_code: Mapped[Optional[str]] = mapped_column(Text)
    teks_standard_id: Mapped[Optional[str]] = mapped_column(Text)
    image_url: Mapped[Optional[str]] = mapped_column(Text)
    image_description: Mapped[Optional[str]] = mapped_column(Text)

    quiz: Mapped[Optional['CurriculumQuizzes']] = relationship('CurriculumQuizzes', back_populates='curriculum_questions')
    teks_standard: Mapped[Optional['TeksStandards']] = relationship('TeksStandards', back_populates='curriculum_questions')
    test: Mapped[Optional['CurriculumTests']] = relationship('CurriculumTests', back_populates='curriculum_questions')
    class_curriculum_questions: Mapped[list['ClassCurriculumQuestions']] = relationship('ClassCurriculumQuestions', back_populates='source_question')


class LessonVideoBlocks(Base):
    __tablename__ = 'lesson_video_blocks'
    __table_args__ = (
        ForeignKeyConstraint(['doc_id'], ['curriculum_docs.id'], ondelete='CASCADE', onupdate='CASCADE', name='lesson_video_blocks_doc_id_fkey'),
        ForeignKeyConstraint(['lesson_id'], ['curriculum_lessons.id'], ondelete='CASCADE', onupdate='CASCADE', name='lesson_video_blocks_lesson_id_fkey'),
        PrimaryKeyConstraint('id', name='lesson_video_blocks_pkey'),
        Index('lesson_video_blocks_doc_id_plate_node_id_key', 'doc_id', 'plate_node_id', unique=True),
        Index('lesson_video_blocks_lesson_id_idx', 'lesson_id'),
        Index('lesson_video_blocks_picked_by_idx', 'picked_by'),
        Index('lesson_video_blocks_video_id_idx', 'video_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    lesson_id: Mapped[str] = mapped_column(Text, nullable=False)
    doc_id: Mapped[str] = mapped_column(Text, nullable=False)
    plate_node_id: Mapped[str] = mapped_column(Text, nullable=False)
    video_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    channel_id: Mapped[str] = mapped_column(Text, nullable=False)
    channel_name: Mapped[str] = mapped_column(Text, nullable=False)
    duration_sec: Mapped[int] = mapped_column(Integer, nullable=False)
    picked_by: Mapped[str] = mapped_column(Text, nullable=False)
    picked_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('true'))

    doc: Mapped['CurriculumDocs'] = relationship('CurriculumDocs', back_populates='lesson_video_blocks')
    lesson: Mapped['CurriculumLessons'] = relationship('CurriculumLessons', back_populates='lesson_video_blocks')


class SimulationScenes(Base):
    __tablename__ = 'simulation_scenes'
    __table_args__ = (
        ForeignKeyConstraint(['task_id'], ['simulation_tasks.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_scenes_task_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_scenes_pkey')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    task_id: Mapped[str] = mapped_column(Text, nullable=False)
    type: Mapped[Simulationscenetype] = mapped_column(Enum(Simulationscenetype, values_callable=lambda cls: [member.value for member in cls], name='SimulationSceneType'), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    title: Mapped[Optional[str]] = mapped_column(Text)
    description: Mapped[Optional[str]] = mapped_column(Text)

    task: Mapped['SimulationTasks'] = relationship('SimulationTasks', back_populates='simulation_scenes')
    simulation_scene_choices: Mapped[list['SimulationSceneChoices']] = relationship('SimulationSceneChoices', back_populates='scene')
    simulation_scene_classify: Mapped[list['SimulationSceneClassify']] = relationship('SimulationSceneClassify', back_populates='scene')
    simulation_scene_description: Mapped[list['SimulationSceneDescription']] = relationship('SimulationSceneDescription', back_populates='scene')
    simulation_scene_interactions: Mapped[list['SimulationSceneInteractions']] = relationship('SimulationSceneInteractions', back_populates='scene')
    simulation_scene_progress: Mapped[list['SimulationSceneProgress']] = relationship('SimulationSceneProgress', back_populates='scene')
    simulation_scene_scores: Mapped[list['SimulationSceneScores']] = relationship('SimulationSceneScores', back_populates='scene')
    simulation_choice_stage_responses: Mapped[list['SimulationChoiceStageResponses']] = relationship('SimulationChoiceStageResponses', back_populates='scene')
    simulation_classify_placements: Mapped[list['SimulationClassifyPlacements']] = relationship('SimulationClassifyPlacements', back_populates='scene')
    interaction_turn_scores: Mapped[list['InteractionTurnScores']] = relationship('InteractionTurnScores', back_populates='scene')


class ClassCurriculumWeeks(Base):
    __tablename__ = 'class_curriculum_weeks'
    __table_args__ = (
        ForeignKeyConstraint(['class_unit_id'], ['class_curriculum_units.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_curriculum_weeks_class_unit_id_fkey'),
        ForeignKeyConstraint(['source_week_id'], ['curriculum_weeks.id'], ondelete='RESTRICT', onupdate='CASCADE', name='class_curriculum_weeks_source_week_id_fkey'),
        PrimaryKeyConstraint('id', name='class_curriculum_weeks_pkey'),
        Index('class_curriculum_weeks_class_unit_id_order_key', 'class_unit_id', 'order', unique=True),
        Index('class_curriculum_weeks_class_unit_id_source_week_id_key', 'class_unit_id', 'source_week_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    class_unit_id: Mapped[str] = mapped_column(Text, nullable=False)
    source_week_id: Mapped[str] = mapped_column(Text, nullable=False)
    week_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    due_date: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    class_unit: Mapped['ClassCurriculumUnits'] = relationship('ClassCurriculumUnits', back_populates='class_curriculum_weeks')
    source_week: Mapped['CurriculumWeeks'] = relationship('CurriculumWeeks', back_populates='class_curriculum_weeks')
    class_curriculum_lessons: Mapped[list['ClassCurriculumLessons']] = relationship('ClassCurriculumLessons', back_populates='class_week')
    class_curriculum_quizzes: Mapped[list['ClassCurriculumQuizzes']] = relationship('ClassCurriculumQuizzes', back_populates='class_week')
    class_curriculum_tests: Mapped[list['ClassCurriculumTests']] = relationship('ClassCurriculumTests', back_populates='class_week')


class SimulationSceneChoices(Base):
    __tablename__ = 'simulation_scene_choices'
    __table_args__ = (
        ForeignKeyConstraint(['scene_id'], ['simulation_scenes.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_scene_choices_scene_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_scene_choices_pkey'),
        Index('simulation_scene_choices_scene_id_key', 'scene_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    scene_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    help_tip: Mapped[Optional[str]] = mapped_column(Text)
    raw_content: Mapped[Optional[dict]] = mapped_column(JSONB)

    scene: Mapped['SimulationScenes'] = relationship('SimulationScenes', back_populates='simulation_scene_choices')
    simulation_choice_stages: Mapped[list['SimulationChoiceStages']] = relationship('SimulationChoiceStages', back_populates='choice')
    simulation_choice_stage_responses: Mapped[list['SimulationChoiceStageResponses']] = relationship('SimulationChoiceStageResponses', back_populates='choice')


class SimulationSceneClassify(Base):
    __tablename__ = 'simulation_scene_classify'
    __table_args__ = (
        ForeignKeyConstraint(['scene_id'], ['simulation_scenes.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_scene_classify_scene_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_scene_classify_pkey'),
        Index('simulation_scene_classify_scene_id_key', 'scene_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    scene_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    help_tip: Mapped[Optional[str]] = mapped_column(Text)
    items_heading: Mapped[Optional[str]] = mapped_column(Text)
    submit_title: Mapped[Optional[str]] = mapped_column(Text)
    empty_state_message: Mapped[Optional[str]] = mapped_column(Text)
    raw_content: Mapped[Optional[dict]] = mapped_column(JSONB)

    scene: Mapped['SimulationScenes'] = relationship('SimulationScenes', back_populates='simulation_scene_classify')
    simulation_classify_bins: Mapped[list['SimulationClassifyBins']] = relationship('SimulationClassifyBins', back_populates='classify')
    simulation_classify_items: Mapped[list['SimulationClassifyItems']] = relationship('SimulationClassifyItems', back_populates='classify')
    simulation_classify_placements: Mapped[list['SimulationClassifyPlacements']] = relationship('SimulationClassifyPlacements', back_populates='classify')


class SimulationSceneDescription(Base):
    __tablename__ = 'simulation_scene_description'
    __table_args__ = (
        ForeignKeyConstraint(['scene_id'], ['simulation_scenes.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_scene_description_scene_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_scene_description_pkey'),
        Index('simulation_scene_description_scene_id_key', 'scene_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    scene_id: Mapped[str] = mapped_column(Text, nullable=False)
    markdown: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)

    scene: Mapped['SimulationScenes'] = relationship('SimulationScenes', back_populates='simulation_scene_description')


class SimulationSceneInteractions(Base):
    __tablename__ = 'simulation_scene_interactions'
    __table_args__ = (
        ForeignKeyConstraint(['scene_id'], ['simulation_scenes.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_scene_interactions_scene_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_scene_interactions_pkey'),
        Index('simulation_scene_interactions_scene_id_key', 'scene_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    scene_id: Mapped[str] = mapped_column(Text, nullable=False)
    persona_name: Mapped[str] = mapped_column(Text, nullable=False)
    briefing_opening: Mapped[str] = mapped_column(Text, nullable=False)
    max_turns: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('12'))
    max_duration_sec: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('480'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    persona_role: Mapped[Optional[str]] = mapped_column(Text)
    persona_style: Mapped[Optional[str]] = mapped_column(Text)
    briefing_summary: Mapped[Optional[str]] = mapped_column(Text)
    briefing_setting: Mapped[Optional[str]] = mapped_column(Text)
    difficulty: Mapped[Optional[str]] = mapped_column(Text)
    reading_level: Mapped[Optional[str]] = mapped_column(Text)
    voice_id: Mapped[Optional[str]] = mapped_column(Text)
    voice_model_id: Mapped[Optional[str]] = mapped_column(Text)

    scene: Mapped['SimulationScenes'] = relationship('SimulationScenes', back_populates='simulation_scene_interactions')
    interaction_agent_profiles: Mapped[list['InteractionAgentProfiles']] = relationship('InteractionAgentProfiles', back_populates='interaction')
    interaction_objectives: Mapped[list['InteractionObjectives']] = relationship('InteractionObjectives', back_populates='interaction')
    interaction_rubric_items: Mapped[list['InteractionRubricItems']] = relationship('InteractionRubricItems', back_populates='interaction')
    interaction_conversation_sessions: Mapped[list['InteractionConversationSessions']] = relationship('InteractionConversationSessions', back_populates='interaction')


class SimulationSceneProgress(Base):
    __tablename__ = 'simulation_scene_progress'
    __table_args__ = (
        ForeignKeyConstraint(['scene_id'], ['simulation_scenes.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_scene_progress_scene_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_scene_progress_user_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_scene_progress_pkey'),
        Index('simulation_scene_progress_scene_id_user_id_key', 'scene_id', 'user_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    scene_id: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    completed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    scene: Mapped['SimulationScenes'] = relationship('SimulationScenes', back_populates='simulation_scene_progress')
    user: Mapped['Users'] = relationship('Users', back_populates='simulation_scene_progress')


class SimulationSceneScores(Base):
    __tablename__ = 'simulation_scene_scores'
    __table_args__ = (
        ForeignKeyConstraint(['scene_id'], ['simulation_scenes.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_scene_scores_scene_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_scene_scores_user_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_scene_scores_pkey'),
        Index('simulation_scene_scores_scene_id_user_id_key', 'scene_id', 'user_id', unique=True),
        Index('simulation_scene_scores_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    scene_id: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    score: Mapped[float] = mapped_column(Double(53), nullable=False)
    max_score: Mapped[float] = mapped_column(Double(53), nullable=False)
    status: Mapped[Simulationscenescorestatus] = mapped_column(Enum(Simulationscenescorestatus, values_callable=lambda cls: [member.value for member in cls], name='SimulationSceneScoreStatus'), nullable=False, server_default=text('\'pending\'::"SimulationSceneScoreStatus"'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    breakdown: Mapped[Optional[dict]] = mapped_column(JSONB)
    error: Mapped[Optional[str]] = mapped_column(Text)

    scene: Mapped['SimulationScenes'] = relationship('SimulationScenes', back_populates='simulation_scene_scores')
    user: Mapped['Users'] = relationship('Users', back_populates='simulation_scene_scores')


class ClassCurriculumLessons(Base):
    __tablename__ = 'class_curriculum_lessons'
    __table_args__ = (
        ForeignKeyConstraint(['class_week_id'], ['class_curriculum_weeks.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_curriculum_lessons_class_week_id_fkey'),
        ForeignKeyConstraint(['source_lesson_id'], ['curriculum_lessons.id'], ondelete='RESTRICT', onupdate='CASCADE', name='class_curriculum_lessons_source_lesson_id_fkey'),
        ForeignKeyConstraint(['teks_standard_id'], ['teks_standards.id'], ondelete='SET NULL', onupdate='CASCADE', name='class_curriculum_lessons_teks_standard_id_fkey'),
        PrimaryKeyConstraint('id', name='class_curriculum_lessons_pkey'),
        Index('class_curriculum_lessons_class_week_id_order_key', 'class_week_id', 'order', unique=True),
        Index('class_curriculum_lessons_class_week_id_source_lesson_id_key', 'class_week_id', 'source_lesson_id', unique=True),
        Index('class_curriculum_lessons_doc_id_key', 'doc_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    class_week_id: Mapped[str] = mapped_column(Text, nullable=False)
    source_lesson_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('50'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    video_duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    objective: Mapped[Optional[str]] = mapped_column(Text)
    tool_activity_config: Mapped[Optional[dict]] = mapped_column(JSONB)
    reflection_prompt: Mapped[Optional[str]] = mapped_column(Text)
    vocabulary: Mapped[Optional[list[str]]] = mapped_column(ARRAY(Text()))
    teks_code: Mapped[Optional[str]] = mapped_column(Text)
    teks_objective: Mapped[Optional[str]] = mapped_column(Text)
    teks_standard_id: Mapped[Optional[str]] = mapped_column(Text)
    doc_id: Mapped[Optional[str]] = mapped_column(Text)

    class_week: Mapped['ClassCurriculumWeeks'] = relationship('ClassCurriculumWeeks', back_populates='class_curriculum_lessons')
    source_lesson: Mapped['CurriculumLessons'] = relationship('CurriculumLessons', back_populates='class_curriculum_lessons')
    teks_standard: Mapped[Optional['TeksStandards']] = relationship('TeksStandards', back_populates='class_curriculum_lessons')
    peer_review_assignments: Mapped[list['PeerReviewAssignments']] = relationship('PeerReviewAssignments', back_populates='lesson')
    student_lesson_progress: Mapped[list['StudentLessonProgress']] = relationship('StudentLessonProgress', back_populates='class_lesson')


class ClassCurriculumQuizzes(Base):
    __tablename__ = 'class_curriculum_quizzes'
    __table_args__ = (
        ForeignKeyConstraint(['class_week_id'], ['class_curriculum_weeks.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_curriculum_quizzes_class_week_id_fkey'),
        ForeignKeyConstraint(['source_quiz_id'], ['curriculum_quizzes.id'], ondelete='RESTRICT', onupdate='CASCADE', name='class_curriculum_quizzes_source_quiz_id_fkey'),
        PrimaryKeyConstraint('id', name='class_curriculum_quizzes_pkey'),
        Index('class_curriculum_quizzes_class_week_id_key', 'class_week_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    class_week_id: Mapped[str] = mapped_column(Text, nullable=False)
    source_quiz_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)

    class_week: Mapped['ClassCurriculumWeeks'] = relationship('ClassCurriculumWeeks', back_populates='class_curriculum_quizzes')
    source_quiz: Mapped['CurriculumQuizzes'] = relationship('CurriculumQuizzes', back_populates='class_curriculum_quizzes')
    class_curriculum_questions: Mapped[list['ClassCurriculumQuestions']] = relationship('ClassCurriculumQuestions', back_populates='class_quiz')
    student_quiz_submissions: Mapped[list['StudentQuizSubmissions']] = relationship('StudentQuizSubmissions', back_populates='class_quiz')


class ClassCurriculumTests(Base):
    __tablename__ = 'class_curriculum_tests'
    __table_args__ = (
        ForeignKeyConstraint(['class_week_id'], ['class_curriculum_weeks.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_curriculum_tests_class_week_id_fkey'),
        ForeignKeyConstraint(['source_test_id'], ['curriculum_tests.id'], ondelete='RESTRICT', onupdate='CASCADE', name='class_curriculum_tests_source_test_id_fkey'),
        PrimaryKeyConstraint('id', name='class_curriculum_tests_pkey'),
        Index('class_curriculum_tests_class_week_id_key', 'class_week_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    class_week_id: Mapped[str] = mapped_column(Text, nullable=False)
    source_test_id: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    question_count: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('20'))
    passing_score: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('70'))
    max_attempts: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('3'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)

    class_week: Mapped['ClassCurriculumWeeks'] = relationship('ClassCurriculumWeeks', back_populates='class_curriculum_tests')
    source_test: Mapped['CurriculumTests'] = relationship('CurriculumTests', back_populates='class_curriculum_tests')
    class_curriculum_questions: Mapped[list['ClassCurriculumQuestions']] = relationship('ClassCurriculumQuestions', back_populates='class_test')
    student_test_submissions: Mapped[list['StudentTestSubmissions']] = relationship('StudentTestSubmissions', back_populates='class_test')


class InteractionAgentProfiles(Base):
    __tablename__ = 'interaction_agent_profiles'
    __table_args__ = (
        ForeignKeyConstraint(['interaction_id'], ['simulation_scene_interactions.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_agent_profiles_interaction_id_fkey'),
        PrimaryKeyConstraint('id', name='interaction_agent_profiles_pkey'),
        Index('interaction_agent_profiles_interaction_id_agent_key_key', 'interaction_id', 'agent_key', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    interaction_id: Mapped[str] = mapped_column(Text, nullable=False)
    agent_key: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    cluster: Mapped[Optional[str]] = mapped_column(Text)
    role: Mapped[Optional[str]] = mapped_column(Text)
    speech_style: Mapped[Optional[str]] = mapped_column(Text)
    fallback_hints: Mapped[Optional[str]] = mapped_column(Text)
    voice_id: Mapped[Optional[str]] = mapped_column(Text)
    voice_model_id: Mapped[Optional[str]] = mapped_column(Text)
    similarity_hash: Mapped[Optional[str]] = mapped_column(Text)
    pinecone_vector_id: Mapped[Optional[str]] = mapped_column(Text)

    interaction: Mapped['SimulationSceneInteractions'] = relationship('SimulationSceneInteractions', back_populates='interaction_agent_profiles')
    interaction_conversation_sessions: Mapped[list['InteractionConversationSessions']] = relationship('InteractionConversationSessions', back_populates='agent_profile')


class InteractionObjectives(Base):
    __tablename__ = 'interaction_objectives'
    __table_args__ = (
        ForeignKeyConstraint(['interaction_id'], ['simulation_scene_interactions.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_objectives_interaction_id_fkey'),
        PrimaryKeyConstraint('id', name='interaction_objectives_pkey'),
        Index('interaction_objectives_interaction_id_order_idx', 'interaction_id', 'order')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    interaction_id: Mapped[str] = mapped_column(Text, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    label: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    completion_signal: Mapped[Optional[str]] = mapped_column(Text)

    interaction: Mapped['SimulationSceneInteractions'] = relationship('SimulationSceneInteractions', back_populates='interaction_objectives')
    interaction_conversation_turns: Mapped[list['InteractionConversationTurns']] = relationship('InteractionConversationTurns', back_populates='objective')


class InteractionRubricItems(Base):
    __tablename__ = 'interaction_rubric_items'
    __table_args__ = (
        ForeignKeyConstraint(['interaction_id'], ['simulation_scene_interactions.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_rubric_items_interaction_id_fkey'),
        PrimaryKeyConstraint('id', name='interaction_rubric_items_pkey'),
        Index('interaction_rubric_items_interaction_id_key_idx', 'interaction_id', 'key')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    interaction_id: Mapped[str] = mapped_column(Text, nullable=False)
    key: Mapped[str] = mapped_column(Text, nullable=False)
    weight: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('1'))
    description: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)

    interaction: Mapped['SimulationSceneInteractions'] = relationship('SimulationSceneInteractions', back_populates='interaction_rubric_items')
    interaction_conversation_turn_scores: Mapped[list['InteractionConversationTurnScores']] = relationship('InteractionConversationTurnScores', back_populates='rubric')


class SimulationChoiceStages(Base):
    __tablename__ = 'simulation_choice_stages'
    __table_args__ = (
        ForeignKeyConstraint(['choice_id'], ['simulation_scene_choices.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_choice_stages_choice_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_choice_stages_pkey'),
        Index('simulation_choice_stages_choice_id_external_id_key', 'choice_id', 'external_id', unique=True),
        Index('simulation_choice_stages_choice_id_order_idx', 'choice_id', 'order')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    choice_id: Mapped[str] = mapped_column(Text, nullable=False)
    external_id: Mapped[str] = mapped_column(Text, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    allow_unsure: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    mode: Mapped[Simulationchoicestagemode] = mapped_column(Enum(Simulationchoicestagemode, values_callable=lambda cls: [member.value for member in cls], name='SimulationChoiceStageMode'), nullable=False, server_default=text('\'single\'::"SimulationChoiceStageMode"'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)

    choice: Mapped['SimulationSceneChoices'] = relationship('SimulationSceneChoices', back_populates='simulation_choice_stages')
    simulation_choice_options: Mapped[list['SimulationChoiceOptions']] = relationship('SimulationChoiceOptions', back_populates='stage')
    simulation_choice_stage_responses: Mapped[list['SimulationChoiceStageResponses']] = relationship('SimulationChoiceStageResponses', back_populates='stage')
    simulation_choice_stage_correct_options: Mapped[list['SimulationChoiceStageCorrectOptions']] = relationship('SimulationChoiceStageCorrectOptions', back_populates='stage')


class SimulationClassifyBins(Base):
    __tablename__ = 'simulation_classify_bins'
    __table_args__ = (
        ForeignKeyConstraint(['classify_id'], ['simulation_scene_classify.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_classify_bins_classify_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_classify_bins_pkey'),
        Index('simulation_classify_bins_classify_id_external_id_key', 'classify_id', 'external_id', unique=True),
        Index('simulation_classify_bins_classify_id_order_idx', 'classify_id', 'order')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    classify_id: Mapped[str] = mapped_column(Text, nullable=False)
    external_id: Mapped[str] = mapped_column(Text, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text)
    color: Mapped[Optional[str]] = mapped_column(Text)
    bg_color: Mapped[Optional[str]] = mapped_column(Text)
    border_color: Mapped[Optional[str]] = mapped_column(Text)

    classify: Mapped['SimulationSceneClassify'] = relationship('SimulationSceneClassify', back_populates='simulation_classify_bins')
    simulation_classify_items: Mapped[list['SimulationClassifyItems']] = relationship('SimulationClassifyItems', back_populates='correct_bin')
    simulation_classify_placements: Mapped[list['SimulationClassifyPlacements']] = relationship('SimulationClassifyPlacements', back_populates='bin')


class ClassCurriculumQuestions(Base):
    __tablename__ = 'class_curriculum_questions'
    __table_args__ = (
        ForeignKeyConstraint(['class_quiz_id'], ['class_curriculum_quizzes.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_curriculum_questions_class_quiz_id_fkey'),
        ForeignKeyConstraint(['class_test_id'], ['class_curriculum_tests.id'], ondelete='CASCADE', onupdate='CASCADE', name='class_curriculum_questions_class_test_id_fkey'),
        ForeignKeyConstraint(['source_question_id'], ['curriculum_questions.id'], ondelete='RESTRICT', onupdate='CASCADE', name='class_curriculum_questions_source_question_id_fkey'),
        ForeignKeyConstraint(['teks_standard_id'], ['teks_standards.id'], ondelete='SET NULL', onupdate='CASCADE', name='class_curriculum_questions_teks_standard_id_fkey'),
        PrimaryKeyConstraint('id', name='class_curriculum_questions_pkey'),
        Index('class_curriculum_questions_class_quiz_id_idx', 'class_quiz_id'),
        Index('class_curriculum_questions_class_test_id_idx', 'class_test_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    source_question_id: Mapped[str] = mapped_column(Text, nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[dict] = mapped_column(JSONB, nullable=False)
    order: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    class_quiz_id: Mapped[Optional[str]] = mapped_column(Text)
    class_test_id: Mapped[Optional[str]] = mapped_column(Text)
    explanation: Mapped[Optional[str]] = mapped_column(Text)
    teks_code: Mapped[Optional[str]] = mapped_column(Text)
    teks_standard_id: Mapped[Optional[str]] = mapped_column(Text)
    image_url: Mapped[Optional[str]] = mapped_column(Text)
    image_description: Mapped[Optional[str]] = mapped_column(Text)

    class_quiz: Mapped[Optional['ClassCurriculumQuizzes']] = relationship('ClassCurriculumQuizzes', back_populates='class_curriculum_questions')
    class_test: Mapped[Optional['ClassCurriculumTests']] = relationship('ClassCurriculumTests', back_populates='class_curriculum_questions')
    source_question: Mapped['CurriculumQuestions'] = relationship('CurriculumQuestions', back_populates='class_curriculum_questions')
    teks_standard: Mapped[Optional['TeksStandards']] = relationship('TeksStandards', back_populates='class_curriculum_questions')


class InteractionConversationSessions(Base):
    __tablename__ = 'interaction_conversation_sessions'
    __table_args__ = (
        ForeignKeyConstraint(['agent_profile_id'], ['interaction_agent_profiles.id'], ondelete='SET NULL', onupdate='CASCADE', name='interaction_conversation_sessions_agent_profile_id_fkey'),
        ForeignKeyConstraint(['interaction_id'], ['simulation_scene_interactions.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_conversation_sessions_interaction_id_fkey'),
        ForeignKeyConstraint(['organization_id'], ['organizations.id'], ondelete='SET NULL', onupdate='CASCADE', name='interaction_conversation_sessions_organization_id_fkey'),
        PrimaryKeyConstraint('id', name='interaction_conversation_sessions_pkey'),
        Index('interaction_conversation_sessions_interaction_id_status_idx', 'interaction_id', 'status'),
        Index('interaction_conversation_sessions_organization_id_idx', 'organization_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    interaction_id: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    max_turns: Mapped[int] = mapped_column(Integer, nullable=False)
    max_duration_sec: Mapped[int] = mapped_column(Integer, nullable=False)
    started_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    agent_profile_id: Mapped[Optional[str]] = mapped_column(Text)
    ended_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    completion_reason: Mapped[Optional[str]] = mapped_column(Text)
    summary: Mapped[Optional[str]] = mapped_column(Text)
    score: Mapped[Optional[int]] = mapped_column(Integer)
    token_count: Mapped[Optional[int]] = mapped_column(Integer)
    objective_state: Mapped[Optional[dict]] = mapped_column(JSONB)
    resume_state_json: Mapped[Optional[dict]] = mapped_column(JSONB)
    resume_state_updated_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    organization_id: Mapped[Optional[str]] = mapped_column(Text)

    agent_profile: Mapped[Optional['InteractionAgentProfiles']] = relationship('InteractionAgentProfiles', back_populates='interaction_conversation_sessions')
    interaction: Mapped['SimulationSceneInteractions'] = relationship('SimulationSceneInteractions', back_populates='interaction_conversation_sessions')
    organization: Mapped[Optional['Organizations']] = relationship('Organizations', back_populates='interaction_conversation_sessions')
    interaction_conversation_turns: Mapped[list['InteractionConversationTurns']] = relationship('InteractionConversationTurns', back_populates='session')
    interaction_turn_scores: Mapped[list['InteractionTurnScores']] = relationship('InteractionTurnScores', back_populates='conversation')


class PeerReviewAssignments(Base):
    __tablename__ = 'peer_review_assignments'
    __table_args__ = (
        ForeignKeyConstraint(['class_id'], ['classes.id'], ondelete='CASCADE', onupdate='CASCADE', name='peer_review_assignments_class_id_fkey'),
        ForeignKeyConstraint(['lesson_id'], ['class_curriculum_lessons.id'], ondelete='CASCADE', onupdate='CASCADE', name='peer_review_assignments_lesson_id_fkey'),
        ForeignKeyConstraint(['reviewee_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='peer_review_assignments_reviewee_id_fkey'),
        ForeignKeyConstraint(['reviewer_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='peer_review_assignments_reviewer_id_fkey'),
        PrimaryKeyConstraint('id', name='peer_review_assignments_pkey'),
        Index('peer_review_assignments_class_id_lesson_id_reviewer_id_revi_key', 'class_id', 'lesson_id', 'reviewer_id', 'reviewee_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    class_id: Mapped[str] = mapped_column(Text, nullable=False)
    lesson_id: Mapped[str] = mapped_column(Text, nullable=False)
    reviewer_id: Mapped[str] = mapped_column(Text, nullable=False)
    reviewee_id: Mapped[str] = mapped_column(Text, nullable=False)
    shared_item_type: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    feedback: Mapped[Optional[dict]] = mapped_column(JSONB)
    submitted_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    class_: Mapped['Classes'] = relationship('Classes', back_populates='peer_review_assignments')
    lesson: Mapped['ClassCurriculumLessons'] = relationship('ClassCurriculumLessons', back_populates='peer_review_assignments')
    reviewee: Mapped['Users'] = relationship('Users', foreign_keys=[reviewee_id], back_populates='peer_review_assignments_reviewee')
    reviewer: Mapped['Users'] = relationship('Users', foreign_keys=[reviewer_id], back_populates='peer_review_assignments_reviewer')


class SimulationChoiceOptions(Base):
    __tablename__ = 'simulation_choice_options'
    __table_args__ = (
        ForeignKeyConstraint(['stage_id'], ['simulation_choice_stages.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_choice_options_stage_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_choice_options_pkey'),
        Index('simulation_choice_options_stage_id_external_id_key', 'stage_id', 'external_id', unique=True),
        Index('simulation_choice_options_stage_id_idx', 'stage_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    stage_id: Mapped[str] = mapped_column(Text, nullable=False)
    external_id: Mapped[str] = mapped_column(Text, nullable=False)
    label: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    image_url: Mapped[Optional[str]] = mapped_column(Text)

    stage: Mapped['SimulationChoiceStages'] = relationship('SimulationChoiceStages', back_populates='simulation_choice_options')
    simulation_choice_stage_correct_options: Mapped[list['SimulationChoiceStageCorrectOptions']] = relationship('SimulationChoiceStageCorrectOptions', back_populates='option')
    simulation_choice_stage_response_options: Mapped[list['SimulationChoiceStageResponseOptions']] = relationship('SimulationChoiceStageResponseOptions', back_populates='option')


class SimulationChoiceStageResponses(Base):
    __tablename__ = 'simulation_choice_stage_responses'
    __table_args__ = (
        ForeignKeyConstraint(['choice_id'], ['simulation_scene_choices.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_choice_stage_responses_choice_id_fkey'),
        ForeignKeyConstraint(['scene_id'], ['simulation_scenes.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_choice_stage_responses_scene_id_fkey'),
        ForeignKeyConstraint(['stage_id'], ['simulation_choice_stages.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_choice_stage_responses_stage_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_choice_stage_responses_user_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_choice_stage_responses_pkey'),
        Index('simulation_choice_stage_responses_scene_id_stage_id_user_id_key', 'scene_id', 'stage_id', 'user_id', unique=True),
        Index('simulation_choice_stage_responses_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    scene_id: Mapped[str] = mapped_column(Text, nullable=False)
    stage_id: Mapped[str] = mapped_column(Text, nullable=False)
    choice_id: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)

    choice: Mapped['SimulationSceneChoices'] = relationship('SimulationSceneChoices', back_populates='simulation_choice_stage_responses')
    scene: Mapped['SimulationScenes'] = relationship('SimulationScenes', back_populates='simulation_choice_stage_responses')
    stage: Mapped['SimulationChoiceStages'] = relationship('SimulationChoiceStages', back_populates='simulation_choice_stage_responses')
    user: Mapped['Users'] = relationship('Users', back_populates='simulation_choice_stage_responses')
    simulation_choice_stage_response_options: Mapped[list['SimulationChoiceStageResponseOptions']] = relationship('SimulationChoiceStageResponseOptions', back_populates='response')


class SimulationClassifyItems(Base):
    __tablename__ = 'simulation_classify_items'
    __table_args__ = (
        ForeignKeyConstraint(['classify_id'], ['simulation_scene_classify.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_classify_items_classify_id_fkey'),
        ForeignKeyConstraint(['correct_bin_id'], ['simulation_classify_bins.id'], ondelete='SET NULL', onupdate='CASCADE', name='simulation_classify_items_correct_bin_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_classify_items_pkey'),
        Index('simulation_classify_items_classify_id_external_id_key', 'classify_id', 'external_id', unique=True),
        Index('simulation_classify_items_correct_bin_id_idx', 'correct_bin_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    classify_id: Mapped[str] = mapped_column(Text, nullable=False)
    external_id: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    image_url: Mapped[Optional[str]] = mapped_column(Text)
    image_query: Mapped[Optional[str]] = mapped_column(Text)
    correct_bin_id: Mapped[Optional[str]] = mapped_column(Text)

    classify: Mapped['SimulationSceneClassify'] = relationship('SimulationSceneClassify', back_populates='simulation_classify_items')
    correct_bin: Mapped[Optional['SimulationClassifyBins']] = relationship('SimulationClassifyBins', back_populates='simulation_classify_items')
    simulation_classify_placements: Mapped[list['SimulationClassifyPlacements']] = relationship('SimulationClassifyPlacements', back_populates='item')


class StudentLessonProgress(Base):
    __tablename__ = 'student_lesson_progress'
    __table_args__ = (
        ForeignKeyConstraint(['class_id'], ['classes.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_lesson_progress_class_id_fkey'),
        ForeignKeyConstraint(['class_lesson_id'], ['class_curriculum_lessons.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_lesson_progress_class_lesson_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_lesson_progress_user_id_fkey'),
        PrimaryKeyConstraint('id', name='student_lesson_progress_pkey'),
        Index('student_lesson_progress_class_id_idx', 'class_id'),
        Index('student_lesson_progress_user_id_class_lesson_id_key', 'user_id', 'class_lesson_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    class_id: Mapped[str] = mapped_column(Text, nullable=False)
    class_lesson_id: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[Curriculumprogressstatus] = mapped_column(Enum(Curriculumprogressstatus, values_callable=lambda cls: [member.value for member in cls], name='CurriculumProgressStatus'), nullable=False, server_default=text('\'NOT_STARTED\'::"CurriculumProgressStatus"'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    started_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    completed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    reflection: Mapped[Optional[str]] = mapped_column(Text)
    tool_session_id: Mapped[Optional[str]] = mapped_column(Text)

    class_: Mapped['Classes'] = relationship('Classes', back_populates='student_lesson_progress')
    class_lesson: Mapped['ClassCurriculumLessons'] = relationship('ClassCurriculumLessons', back_populates='student_lesson_progress')
    user: Mapped['Users'] = relationship('Users', back_populates='student_lesson_progress')
    lesson_tool_sessions: Mapped[list['LessonToolSessions']] = relationship('LessonToolSessions', back_populates='lesson_progress')
    student_lesson_workspaces: Mapped[list['StudentLessonWorkspaces']] = relationship('StudentLessonWorkspaces', back_populates='lesson_progress')


class StudentQuizSubmissions(Base):
    __tablename__ = 'student_quiz_submissions'
    __table_args__ = (
        ForeignKeyConstraint(['class_id'], ['classes.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_quiz_submissions_class_id_fkey'),
        ForeignKeyConstraint(['class_quiz_id'], ['class_curriculum_quizzes.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_quiz_submissions_class_quiz_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_quiz_submissions_user_id_fkey'),
        PrimaryKeyConstraint('id', name='student_quiz_submissions_pkey'),
        Index('student_quiz_submissions_class_id_idx', 'class_id'),
        Index('student_quiz_submissions_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    class_id: Mapped[str] = mapped_column(Text, nullable=False)
    class_quiz_id: Mapped[str] = mapped_column(Text, nullable=False)
    answers: Mapped[dict] = mapped_column(JSONB, nullable=False)
    score: Mapped[float] = mapped_column(Double(53), nullable=False)
    submitted_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))

    class_: Mapped['Classes'] = relationship('Classes', back_populates='student_quiz_submissions')
    class_quiz: Mapped['ClassCurriculumQuizzes'] = relationship('ClassCurriculumQuizzes', back_populates='student_quiz_submissions')
    user: Mapped['Users'] = relationship('Users', back_populates='student_quiz_submissions')


class StudentTestSubmissions(Base):
    __tablename__ = 'student_test_submissions'
    __table_args__ = (
        ForeignKeyConstraint(['class_id'], ['classes.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_test_submissions_class_id_fkey'),
        ForeignKeyConstraint(['class_test_id'], ['class_curriculum_tests.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_test_submissions_class_test_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_test_submissions_user_id_fkey'),
        PrimaryKeyConstraint('id', name='student_test_submissions_pkey'),
        Index('student_test_submissions_class_id_idx', 'class_id'),
        Index('student_test_submissions_user_id_class_test_id_attempt_numb_key', 'user_id', 'class_test_id', 'attempt_number', unique=True),
        Index('student_test_submissions_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    class_id: Mapped[str] = mapped_column(Text, nullable=False)
    class_test_id: Mapped[str] = mapped_column(Text, nullable=False)
    answers: Mapped[dict] = mapped_column(JSONB, nullable=False)
    score: Mapped[float] = mapped_column(Double(53), nullable=False)
    passed: Mapped[bool] = mapped_column(Boolean, nullable=False)
    attempt_number: Mapped[int] = mapped_column(Integer, nullable=False)
    submitted_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))

    class_: Mapped['Classes'] = relationship('Classes', back_populates='student_test_submissions')
    class_test: Mapped['ClassCurriculumTests'] = relationship('ClassCurriculumTests', back_populates='student_test_submissions')
    user: Mapped['Users'] = relationship('Users', back_populates='student_test_submissions')


class InteractionConversationTurns(Base):
    __tablename__ = 'interaction_conversation_turns'
    __table_args__ = (
        ForeignKeyConstraint(['objective_id'], ['interaction_objectives.id'], ondelete='SET NULL', onupdate='CASCADE', name='interaction_conversation_turns_objective_id_fkey'),
        ForeignKeyConstraint(['session_id'], ['interaction_conversation_sessions.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_conversation_turns_session_id_fkey'),
        PrimaryKeyConstraint('id', name='interaction_conversation_turns_pkey'),
        Index('interaction_conversation_turns_session_id_sequence_idx', 'session_id', 'sequence')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    session_id: Mapped[str] = mapped_column(Text, nullable=False)
    speaker: Mapped[str] = mapped_column(Text, nullable=False)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    hint_provided: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text('false'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    objective_id: Mapped[Optional[str]] = mapped_column(Text)
    transcript: Mapped[Optional[str]] = mapped_column(Text)
    transcript_confidence: Mapped[Optional[float]] = mapped_column(Double(53))
    audio_url: Mapped[Optional[str]] = mapped_column(Text)
    voice_id: Mapped[Optional[str]] = mapped_column(Text)
    latency_ms: Mapped[Optional[int]] = mapped_column(Integer)
    evaluation_status: Mapped[Optional[str]] = mapped_column(Text)
    transcript_words_key: Mapped[Optional[str]] = mapped_column(Text)
    transcript_words_sha256: Mapped[Optional[str]] = mapped_column(Text)
    hint_items: Mapped[Optional[dict]] = mapped_column(JSONB)
    hint_text: Mapped[Optional[str]] = mapped_column(Text)

    objective: Mapped[Optional['InteractionObjectives']] = relationship('InteractionObjectives', back_populates='interaction_conversation_turns')
    session: Mapped['InteractionConversationSessions'] = relationship('InteractionConversationSessions', back_populates='interaction_conversation_turns')
    interaction_conversation_turn_scores: Mapped[list['InteractionConversationTurnScores']] = relationship('InteractionConversationTurnScores', back_populates='turn')
    interaction_turn_scores: Mapped[list['InteractionTurnScores']] = relationship('InteractionTurnScores', back_populates='turn')


class LessonToolSessions(Base):
    __tablename__ = 'lesson_tool_sessions'
    __table_args__ = (
        ForeignKeyConstraint(['lesson_progress_id'], ['student_lesson_progress.id'], ondelete='CASCADE', onupdate='CASCADE', name='lesson_tool_sessions_lesson_progress_id_fkey'),
        PrimaryKeyConstraint('id', name='lesson_tool_sessions_pkey'),
        Index('lesson_tool_sessions_lesson_progress_id_idx', 'lesson_progress_id'),
        Index('lesson_tool_sessions_lesson_progress_id_tool_type_speech_se_key', 'lesson_progress_id', 'tool_type', 'speech_session_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    lesson_progress_id: Mapped[str] = mapped_column(Text, nullable=False)
    tool_type: Mapped[Curriculumtooltype] = mapped_column(Enum(Curriculumtooltype, values_callable=lambda cls: [member.value for member in cls], name='CurriculumToolType'), nullable=False)
    status: Mapped[Toolsessionstatus] = mapped_column(Enum(Toolsessionstatus, values_callable=lambda cls: [member.value for member in cls], name='ToolSessionStatus'), nullable=False, server_default=text('\'LAUNCHED\'::"ToolSessionStatus"'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    cv_session_id: Mapped[Optional[str]] = mapped_column(Text)
    speech_session_id: Mapped[Optional[str]] = mapped_column(Text)
    interview_session_id: Mapped[Optional[str]] = mapped_column(Text)
    simulation_run_id: Mapped[Optional[str]] = mapped_column(Text)
    score: Mapped[Optional[float]] = mapped_column(Double(53))
    completed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    lesson_progress: Mapped['StudentLessonProgress'] = relationship('StudentLessonProgress', back_populates='lesson_tool_sessions')


class SimulationChoiceStageCorrectOptions(Base):
    __tablename__ = 'simulation_choice_stage_correct_options'
    __table_args__ = (
        ForeignKeyConstraint(['option_id'], ['simulation_choice_options.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_choice_stage_correct_options_option_id_fkey'),
        ForeignKeyConstraint(['stage_id'], ['simulation_choice_stages.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_choice_stage_correct_options_stage_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_choice_stage_correct_options_pkey'),
        Index('simulation_choice_stage_correct_options_stage_id_option_id_key', 'stage_id', 'option_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    stage_id: Mapped[str] = mapped_column(Text, nullable=False)
    option_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))

    option: Mapped['SimulationChoiceOptions'] = relationship('SimulationChoiceOptions', back_populates='simulation_choice_stage_correct_options')
    stage: Mapped['SimulationChoiceStages'] = relationship('SimulationChoiceStages', back_populates='simulation_choice_stage_correct_options')


class SimulationChoiceStageResponseOptions(Base):
    __tablename__ = 'simulation_choice_stage_response_options'
    __table_args__ = (
        ForeignKeyConstraint(['option_id'], ['simulation_choice_options.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_choice_stage_response_options_option_id_fkey'),
        ForeignKeyConstraint(['response_id'], ['simulation_choice_stage_responses.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_choice_stage_response_options_response_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_choice_stage_response_options_pkey'),
        Index('simulation_choice_stage_response_options_response_id_option_key', 'response_id', 'option_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    response_id: Mapped[str] = mapped_column(Text, nullable=False)
    option_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))

    option: Mapped['SimulationChoiceOptions'] = relationship('SimulationChoiceOptions', back_populates='simulation_choice_stage_response_options')
    response: Mapped['SimulationChoiceStageResponses'] = relationship('SimulationChoiceStageResponses', back_populates='simulation_choice_stage_response_options')


class SimulationClassifyPlacements(Base):
    __tablename__ = 'simulation_classify_placements'
    __table_args__ = (
        ForeignKeyConstraint(['bin_id'], ['simulation_classify_bins.id'], ondelete='SET NULL', onupdate='CASCADE', name='simulation_classify_placements_bin_id_fkey'),
        ForeignKeyConstraint(['classify_id'], ['simulation_scene_classify.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_classify_placements_classify_id_fkey'),
        ForeignKeyConstraint(['item_id'], ['simulation_classify_items.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_classify_placements_item_id_fkey'),
        ForeignKeyConstraint(['scene_id'], ['simulation_scenes.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_classify_placements_scene_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='simulation_classify_placements_user_id_fkey'),
        PrimaryKeyConstraint('id', name='simulation_classify_placements_pkey'),
        Index('simulation_classify_placements_classify_id_item_id_user_id_key', 'classify_id', 'item_id', 'user_id', unique=True),
        Index('simulation_classify_placements_scene_id_user_id_idx', 'scene_id', 'user_id'),
        Index('simulation_classify_placements_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    classify_id: Mapped[str] = mapped_column(Text, nullable=False)
    scene_id: Mapped[str] = mapped_column(Text, nullable=False)
    item_id: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    bin_id: Mapped[Optional[str]] = mapped_column(Text)

    bin: Mapped[Optional['SimulationClassifyBins']] = relationship('SimulationClassifyBins', back_populates='simulation_classify_placements')
    classify: Mapped['SimulationSceneClassify'] = relationship('SimulationSceneClassify', back_populates='simulation_classify_placements')
    item: Mapped['SimulationClassifyItems'] = relationship('SimulationClassifyItems', back_populates='simulation_classify_placements')
    scene: Mapped['SimulationScenes'] = relationship('SimulationScenes', back_populates='simulation_classify_placements')
    user: Mapped['Users'] = relationship('Users', back_populates='simulation_classify_placements')


class StudentLessonWorkspaces(Base):
    __tablename__ = 'student_lesson_workspaces'
    __table_args__ = (
        ForeignKeyConstraint(['lesson_progress_id'], ['student_lesson_progress.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_lesson_workspaces_lesson_progress_id_fkey'),
        ForeignKeyConstraint(['student_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='student_lesson_workspaces_student_id_fkey'),
        PrimaryKeyConstraint('id', name='student_lesson_workspaces_pkey'),
        Index('student_lesson_workspaces_lesson_progress_id_key', 'lesson_progress_id', unique=True),
        Index('student_lesson_workspaces_student_id_idx', 'student_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    student_id: Mapped[str] = mapped_column(Text, nullable=False)
    lesson_progress_id: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    journal_content: Mapped[Optional[dict]] = mapped_column(JSONB)
    assessment_responses: Mapped[Optional[dict]] = mapped_column(JSONB)
    goal_plan_data: Mapped[Optional[dict]] = mapped_column(JSONB)
    activity_steps: Mapped[Optional[dict]] = mapped_column(JSONB)
    career_search_history: Mapped[Optional[dict]] = mapped_column(JSONB)
    financial_plan_data: Mapped[Optional[dict]] = mapped_column(JSONB)
    activity_journals: Mapped[Optional[dict]] = mapped_column(JSONB)

    lesson_progress: Mapped['StudentLessonProgress'] = relationship('StudentLessonProgress', back_populates='student_lesson_workspaces')
    student: Mapped['Users'] = relationship('Users', back_populates='student_lesson_workspaces')


class InteractionConversationTurnScores(Base):
    __tablename__ = 'interaction_conversation_turn_scores'
    __table_args__ = (
        ForeignKeyConstraint(['rubric_id'], ['interaction_rubric_items.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_conversation_turn_scores_rubric_id_fkey'),
        ForeignKeyConstraint(['turn_id'], ['interaction_conversation_turns.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_conversation_turn_scores_turn_id_fkey'),
        PrimaryKeyConstraint('id', name='interaction_conversation_turn_scores_pkey'),
        Index('interaction_conversation_turn_scores_turn_id_rubric_id_key', 'turn_id', 'rubric_id', unique=True)
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    turn_id: Mapped[str] = mapped_column(Text, nullable=False)
    rubric_id: Mapped[str] = mapped_column(Text, nullable=False)
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    rationale: Mapped[Optional[str]] = mapped_column(Text)

    rubric: Mapped['InteractionRubricItems'] = relationship('InteractionRubricItems', back_populates='interaction_conversation_turn_scores')
    turn: Mapped['InteractionConversationTurns'] = relationship('InteractionConversationTurns', back_populates='interaction_conversation_turn_scores')


class InteractionTurnScores(Base):
    __tablename__ = 'interaction_turn_scores'
    __table_args__ = (
        ForeignKeyConstraint(['conversation_id'], ['interaction_conversation_sessions.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_turn_scores_conversation_id_fkey'),
        ForeignKeyConstraint(['scene_id'], ['simulation_scenes.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_turn_scores_scene_id_fkey'),
        ForeignKeyConstraint(['turn_id'], ['interaction_conversation_turns.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_turn_scores_turn_id_fkey'),
        ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE', onupdate='CASCADE', name='interaction_turn_scores_user_id_fkey'),
        PrimaryKeyConstraint('id', name='interaction_turn_scores_pkey'),
        Index('interaction_turn_scores_conversation_id_idx', 'conversation_id'),
        Index('interaction_turn_scores_scene_id_user_id_sequence_idx', 'scene_id', 'user_id', 'sequence'),
        Index('interaction_turn_scores_status_idx', 'status'),
        Index('interaction_turn_scores_turn_id_key', 'turn_id', unique=True),
        Index('interaction_turn_scores_user_id_idx', 'user_id')
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    scene_id: Mapped[str] = mapped_column(Text, nullable=False)
    user_id: Mapped[str] = mapped_column(Text, nullable=False)
    conversation_id: Mapped[str] = mapped_column(Text, nullable=False)
    turn_id: Mapped[str] = mapped_column(Text, nullable=False)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[Interactionturnscorestatus] = mapped_column(Enum(Interactionturnscorestatus, values_callable=lambda cls: [member.value for member in cls], name='InteractionTurnScoreStatus'), nullable=False, server_default=text('\'queued\'::"InteractionTurnScoreStatus"'))
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text('0'))
    created_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False, server_default=text('CURRENT_TIMESTAMP'))
    updated_at: Mapped[datetime.datetime] = mapped_column(TIMESTAMP(True, 3), nullable=False)
    llm_score: Mapped[Optional[float]] = mapped_column(Double(53))
    audio_score: Mapped[Optional[float]] = mapped_column(Double(53))
    final_score: Mapped[Optional[float]] = mapped_column(Double(53))
    rationale: Mapped[Optional[str]] = mapped_column(Text)
    focus_objectives: Mapped[Optional[dict]] = mapped_column(JSONB)
    suggestions: Mapped[Optional[dict]] = mapped_column(JSONB)
    objective_context: Mapped[Optional[dict]] = mapped_column(JSONB)
    audio_analysis: Mapped[Optional[dict]] = mapped_column(JSONB)
    error: Mapped[Optional[str]] = mapped_column(Text)
    started_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))
    completed_at: Mapped[Optional[datetime.datetime]] = mapped_column(TIMESTAMP(True, 3))

    conversation: Mapped['InteractionConversationSessions'] = relationship('InteractionConversationSessions', back_populates='interaction_turn_scores')
    scene: Mapped['SimulationScenes'] = relationship('SimulationScenes', back_populates='interaction_turn_scores')
    turn: Mapped['InteractionConversationTurns'] = relationship('InteractionConversationTurns', back_populates='interaction_turn_scores')
    user: Mapped['Users'] = relationship('Users', back_populates='interaction_turn_scores')
