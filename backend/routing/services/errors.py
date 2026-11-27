class UpstreamError(Exception):
    """A third-party provider failed or returned something unusable."""


class NoRouteError(Exception):
    """No drivable route exists between the requested points."""
