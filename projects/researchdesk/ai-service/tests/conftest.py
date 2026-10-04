import importlib

import pytest


def pytest_addoption(parser):
    parser.addoption("--implementation", choices=["learner", "reference"], default="learner")


@pytest.fixture
def core(request):
    mode = request.config.getoption("--implementation")
    if mode == "learner":
        return importlib.import_module("researchdesk_ai.learner.core")
    from types import SimpleNamespace

    from researchdesk_ai.reference import graph, retrieval, validation

    return SimpleNamespace(
        retrieve=retrieval.retrieve, validate_output=validation.validate_output, build_graph=graph.build_graph
    )
