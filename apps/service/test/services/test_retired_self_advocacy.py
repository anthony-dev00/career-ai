from services.credits import CreditService
from lib.common import source_modules


def test_credit_service_does_not_expose_retired_self_advocacy_feature():
    assert "self_advocacy_module" not in CreditService.CREDIT_FEATURE_COST
    assert "self_advocacy_module" not in CreditService._DEFAULT_DAILY_SESSION_LIMITS
    assert "self_advocacy_module" not in CreditService._SESSION_RATE_LIMIT_FEATURES


def test_source_modules_do_not_expose_retired_self_advocacy_slug():
    assert not hasattr(source_modules, "SELF_ADVOCACY_BLUEPRINT")

    exported_slugs = {
        value
        for name, value in vars(source_modules).items()
        if name.isupper() and isinstance(value, str)
    }
    assert "self_advocacy.blueprint" not in exported_slugs
