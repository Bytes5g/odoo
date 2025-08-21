import logging
from odoo.sql_db import _logger as sql_db_logger

_logger = logging.getLogger(__name__)
__all__ = ['log_sql']


def log_sql(enabled):
    _logger.info("Enable SQL logging" if enabled else "Disable SQL logging")
    is_log_sql = sql_db_logger.isEnabledFor(logging.DEBUG)
    if enabled and not is_log_sql:
        sql_db_logger.setLevel(logging.DEBUG)
    elif not enabled and is_log_sql:
        sql_db_logger.setLevel(logging.INFO)
