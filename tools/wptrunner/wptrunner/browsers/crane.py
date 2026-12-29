# mypy: allow-untyped-defs
"""
Crane Browser - WebDriver product for wptrunner

crane-webdriver is the browser as a WebDriver server: it is what this product
starts. crane, built beside it, is the command line browser, and takes no port.
"""

import os

from .base import (WebDriverBrowser,  # noqa: F401
                   get_timeout_multiplier)  # noqa: F401
from ..executors import executor_kwargs as base_executor_kwargs
from ..executors.base import PytestExecutor  # noqa: F401
from ..executors.executorwebdriver import (WebDriverTestharnessExecutor,  # noqa: F401
                                           WebDriverRefTestExecutor,  # noqa: F401
                                           WebDriverCrashtestExecutor)  # noqa: F401

__wptrunner__ = {
    "product": "crane",
    "check_args": "check_args",
    "browser": "CraneBrowser",
    "browser_kwargs": "browser_kwargs",
    "executor_kwargs": "executor_kwargs",
    "env_options": "env_options",
    "env_extras": "env_extras",
    "timeout_multiplier": "get_timeout_multiplier",
    "executor": {
        "testharness": "WebDriverTestharnessExecutor",
        "reftest": "WebDriverRefTestExecutor",
        "wdspec": "PytestExecutor",
        "crashtest": "WebDriverCrashtestExecutor"
    }
}


def check_args(**kwargs):
    # With no binary given, the server a build leaves in zig-out/bin is used.
    pass


def server_beside(binary):
    """The WebDriver server for `binary`: the crane-webdriver in its directory,
    or `binary` itself where there is none - it is one, by another name."""
    server = os.path.join(os.path.dirname(binary), "crane-webdriver")
    return server if os.path.exists(server) else binary


def browser_kwargs(logger, test_type, run_info_data, config, **kwargs):
    binary = kwargs.get("binary")
    webdriver_binary = kwargs.get("webdriver_binary")

    if webdriver_binary is None:
        if binary is not None:
            webdriver_binary = server_beside(binary)
        else:
            built = os.path.join(os.getcwd(), "zig-out", "bin", "crane-webdriver")
            if os.path.exists(built):
                webdriver_binary = built

    return {
        "binary": binary,
        "webdriver_binary": webdriver_binary,
        "webdriver_args": kwargs.get("webdriver_args", [])
    }


def executor_kwargs(logger, test_type, test_environment, run_info_data,
                    **kwargs):
    executor_kwargs = base_executor_kwargs(test_type, test_environment, run_info_data, **kwargs)
    # A session looks at the certificates of the pages it opens, and nobody
    # signed the one of the web tests' server. No browserName: whatever answers
    # at the port is Crane, and the tests of New Session name one of their own.
    executor_kwargs["capabilities"] = {"acceptInsecureCerts": True}
    return executor_kwargs


def env_options():
    return {}


def env_extras(**kwargs):
    return []


class CraneBrowser(WebDriverBrowser):
    """crane-webdriver, driven over WebDriver."""

    def restart_on_test_type_change(self, new_test_type, old_test_type):
        # wdspec tests use a protocol class of their own.
        return "wdspec" in (old_test_type, new_test_type)

    def make_command(self):
        # --enable-test-utils: the TestUtils namespace, whose gc() is what
        # common/gc.js collects with (Chromium's run_wpt_tests passes
        # --js-flags=--expose-gc, Firefox's WPT profile sets
        # dom.testing.testutils.enabled). Off in a crane-webdriver not asked.
        return [self.webdriver_binary, "--port", str(self.port),
                "--enable-test-utils"] + self.webdriver_args
