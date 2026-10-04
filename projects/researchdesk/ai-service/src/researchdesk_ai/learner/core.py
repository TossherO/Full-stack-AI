def retrieve(question, sources, top_k=5):
    raise NotImplementedError("A2 TODO: Unicode offsets and authorized lexical/exact retrieval")


def validate_output(raw, operation, sources):
    raise NotImplementedError("A1 TODO: strict result and source citation validation")


def build_graph(runtime, saver):
    raise NotImplementedError("A3/A4 TODO: persisted graph, cancellation and approval interruption")
