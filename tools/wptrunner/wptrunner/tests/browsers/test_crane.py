# mypy: allow-untyped-defs

import os
import sys
from os.path import dirname, join

sys.path.insert(0, join(dirname(__file__), "..", "..", ".."))

from mozlog import structuredlog

from wptrunner.browsers import crane


def executable(directory, name):
    path = directory / name
    path.write_text("")
    path.chmod(0o755)
    return str(path)


def kwargs_for(**kwargs):
    return crane.browser_kwargs(None, "testharness", {}, None, **kwargs)


def command(**kwargs):
    browser = crane.CraneBrowser(structuredlog.StructuredLogger("test"),
                                 manager_number=0,
                                 port=4444,
                                 **kwargs_for(**kwargs))
    return browser.make_command()


def test_the_server_is_started_with_test_utils():
    # TestUtils.gc() is what common/gc.js calls; without it, it allocates and hopes.
    assert command(webdriver_binary="/b/crane-webdriver", webdriver_args=["--verbose"]) == [
        "/b/crane-webdriver", "--port", "4444", "--enable-test-utils", "--verbose"]


def test_the_browser_named_by_binary_is_driven_by_the_server_beside_it(tmp_path):
    # `crane` is the command line browser: it takes no --port.
    browser = executable(tmp_path, "crane")
    server = executable(tmp_path, "crane-webdriver")
    assert kwargs_for(binary=browser)["webdriver_binary"] == server
    assert command(binary=browser)[0] == server


def test_a_server_named_by_binary_is_the_server(tmp_path):
    server = executable(tmp_path, "crane-webdriver")
    assert kwargs_for(binary=server)["webdriver_binary"] == server


def test_the_default_is_the_server_the_build_leaves(tmp_path, monkeypatch):
    built = tmp_path / "zig-out" / "bin"
    built.mkdir(parents=True)
    executable(built, "crane")
    monkeypatch.chdir(tmp_path)
    assert kwargs_for()["webdriver_binary"] is None
    server = executable(built, "crane-webdriver")
    assert os.path.realpath(kwargs_for()["webdriver_binary"]) == os.path.realpath(server)


def test_any_version_is_driven(monkeypatch):
    # A version named here is one a session is refused for once Crane's own moves on.
    monkeypatch.setattr(crane, "base_executor_kwargs", lambda *args, **kwargs: {})
    capabilities = crane.executor_kwargs(None, "testharness", None, {})["capabilities"]
    assert capabilities == {"acceptInsecureCerts": True}
