import logging
import re
import sys

from psycopg2.extensions import STATUS_READY

from odoo.api import Environment
from odoo.modules.registry import Registry
from odoo.service.server import server
from odoo.tools import config

_logger = logging.getLogger(__name__)
__all__ = ['run_tests']

TEST_MODULE_NAME_PATTERN = re.compile(r'^odoo\.addons\.\w+\.tests')


def run_tests(env: Environment, modules: list[str], test_tags: str):
    """Execute test for the given module and test tags."""

    if config['workers'] == 0 and not server.httpd:
        server.http_spawn()

    if env.cr._cnx.status != STATUS_READY:
        # rollback the cr incase it holds a database lock which may cause deadlock while running tests
        _logger.warning("rollback the transaction before testing")
        env.cr.rollback()

    registry = env.registry
    registry.check_signaling()

    _clear_loaded_test_modules()

    config['test_tags'] = test_tags
    config['test_enable'] = True
    report = _run_tests(env.cr.dbname, modules)
    config['test_enable'] = None
    config['test_tags'] = None

    _log_test_report(report)


def _run_tests(db_name, modules):
    from odoo.tests import loader   # noqa: PLC0415
    from odoo.tests.result import OdooTestResult   # noqa: PLC0415

    report = OdooTestResult()

    # Run at_install tests
    with Registry._lock:
        registry = Registry(db_name)
        try:
            # best effort to restore the test environment
            registry.loaded = False
            registry.ready = False
            at_install_suite = loader.make_suite(modules, 'at_install')
            if at_install_suite.countTestCases():
                _logger.info("Running at_install tests for modules: %s", modules)
                report.update(loader.run_suite(at_install_suite, report))
        finally:
            registry.loaded = True
            registry.ready = True

    # Run post_install tests
    post_install_suite = loader.make_suite(modules, 'post_install')
    if post_install_suite.countTestCases():
        _logger.info("Running post_install tests for modules: %s", modules)
        report.update(loader.run_suite(post_install_suite, report))

    return report


def _clear_loaded_test_modules():
    """Clear loaded test modules that may have been modified."""
    for module_key in list(sys.modules):
        if TEST_MODULE_NAME_PATTERN.match(module_key):
            _logger.debug("Removing module from sys.modules for reload: %s", module_key)
            del sys.modules[module_key]


def _log_test_report(report):
    if not report.wasSuccessful():
        log = _logger.error
        color = "\033[31m\033[1m"  # bold red
        message = "Tests failed: "
    elif not report.testsRun:
        log = _logger.warning
        color = "\033[33m\033[1m"  # bold yellow
        message = "No tests executed: "
    else:
        log = _logger.info
        color = "\033[32m\033[1m"  # bold green
        message = "Tests passed: "
    log("%s%s%s\033[0m", color, message, report)
