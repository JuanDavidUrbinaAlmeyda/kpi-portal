class Refused(Exception):
    """An answer the person has to see. The screen turns the code into words, in their language."""

    def __init__(self, status: int, code: str):
        super().__init__(code)
        self.status = status
        self.code = code
