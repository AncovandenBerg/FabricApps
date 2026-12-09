"""Deterministic English name generation, with no third party dependency.

Section 6 specifies Faker with the nl_NL locale. This replaces it, for three
reasons:

1. **Reproducibility.** Faker's generators change between releases, so "the
   same seed gives the same data" would hold only for one pinned version.
   These lists are part of the repository, so a case generated today and the
   same case generated next year are identical by construction.
2. **The notebook has to run in Fabric.** Installing a package inside a
   notebook job is an avoidable moving part. With no dependency beyond numpy
   and pandas, the generator runs on any Fabric runtime with no install step.
3. **Audience.** The contest is judged internationally. Dutch names, towns and
   a KvK registration number ask the reader to decode the setting before they
   can read the evidence, and the evidence is the point. Everything a player
   sees is English: people, suppliers, towns, departments, and the company
   register.

Everything here is a common public name or a constructed company name. No real
person or organisation is intended or referenced.
"""

from __future__ import annotations

import numpy as np

FIRST_NAMES: tuple[str, ...] = (
    'James', 'Oliver', 'Thomas', 'Daniel', 'Michael', 'Robert', 'Andrew',
    'Peter', 'Simon', 'Matthew', 'Stephen', 'Richard', 'Paul', 'Mark',
    'Alan', 'Graham', 'Neil', 'Colin', 'Ian', 'Keith', 'Martin', 'Gareth',
    'Owen', 'Russell',
    'Sarah', 'Emma', 'Claire', 'Rachel', 'Laura', 'Helen', 'Katherine',
    'Joanne', 'Elizabeth', 'Margaret', 'Susan', 'Fiona', 'Alison', 'Nicola',
    'Caroline', 'Diane', 'Louise', 'Hannah', 'Rebecca', 'Victoria',
    'Charlotte', 'Amy', 'Jennifer', 'Gillian',
)

SURNAMES: tuple[str, ...] = (
    'Ashcroft', 'Bramley', 'Carlisle', 'Davenport', 'Ellison', 'Fairbanks',
    'Goodwin', 'Harlow', 'Ingram', 'Jarvis', 'Kendrick', 'Lockwood',
    'Marchant', 'Newell', 'Osborne', 'Pemberton', 'Radcliffe', 'Stanhope',
    'Thornbury', 'Underwood', 'Vance', 'Whitaker', 'Yardley', 'Abbott',
    'Barlow', 'Chadwick', 'Everly', 'Fenwick', 'Granger', 'Hollis',
    'Irving', 'Jepson', 'Kirkby', 'Linton', 'Merrick', 'Norwood',
    'Prescott', 'Rawlins', 'Sheldrake', 'Tarrant', 'Vickery', 'Wexford',
    'Alderton', 'Burnham', 'Colbourne', 'Dunstable', 'Easterby', 'Fallowell',
)

# Irish towns. The ledger is denominated in euro, and Ireland is the English
# speaking country that uses it, so the setting holds together.
#
# Keep this tuple at 36 entries. `NameFactory._pick` draws
# `rng.integers(0, len(pool))`, so changing the length would shift every
# subsequent draw and regenerate the whole case, culprit included.
TOWNS: tuple[str, ...] = (
    'Athlone', 'Ballina', 'Carlow', 'Clonmel', 'Dundalk', 'Ennis',
    'Fermoy', 'Galway', 'Kilkenny', 'Killarney', 'Letterkenny', 'Limerick',
    'Longford', 'Mallow', 'Monaghan', 'Mullingar', 'Naas', 'Navan',
    'Nenagh', 'Portlaoise', 'Roscommon', 'Sligo', 'Thurles', 'Tipperary',
    'Tralee', 'Tuam', 'Tullamore', 'Waterford', 'Westport', 'Wicklow',
    'Youghal', 'Arklow', 'Bandon', 'Cavan', 'Drogheda', 'Enniscorthy',
)

COMPANY_FIELDS: tuple[str, ...] = (
    'Infrastructure', 'Engineering', 'Advisory', 'Services', 'Construction',
    'Installations', 'Logistics', 'Partners', 'Consulting', 'Management',
    'Grounds Maintenance', 'Facilities', 'Transport', 'Surveyors', 'Systems',
    'Catering', 'Cleaning', 'Security', 'Print', 'Training',
)

COMPANY_SUFFIXES: tuple[str, ...] = ('Ltd', 'Group', 'Holdings', '& Sons', '')


class NameFactory:
    """Draws names from one seeded generator, in a fixed order."""

    def __init__(self, rng: np.random.Generator) -> None:
        self.rng = rng
        self._used_people: set[str] = set()
        self._used_companies: set[str] = set()

    def _pick(self, pool: tuple[str, ...]) -> str:
        return pool[int(self.rng.integers(0, len(pool)))]

    def person(self) -> str:
        """A personal name, unique within this case."""
        for _ in range(500):
            candidate = f'{self._pick(FIRST_NAMES)} {self._pick(SURNAMES)}'
            if candidate not in self._used_people:
                self._used_people.add(candidate)
                return candidate
        # Exhausted the combinations. Disambiguate rather than repeat.
        suffix = len(self._used_people)
        candidate = f'{self._pick(FIRST_NAMES)} {self._pick(SURNAMES)}-{suffix}'
        self._used_people.add(candidate)
        return candidate

    def company(self) -> str:
        """A supplier name, unique within this case."""
        for _ in range(500):
            stem = self._pick(SURNAMES)
            field = self._pick(COMPANY_FIELDS)
            suffix = self._pick(COMPANY_SUFFIXES)
            candidate = ' '.join(p for p in (stem, field, suffix) if p)
            if candidate not in self._used_companies:
                self._used_companies.add(candidate)
                return candidate
        suffix = len(self._used_companies)
        candidate = f'{self._pick(SURNAMES)} {self._pick(COMPANY_FIELDS)} {suffix}'
        self._used_companies.add(candidate)
        return candidate

    def town(self) -> str:
        return self._pick(TOWNS)

    # Kept so existing callers do not break; `town` is the name that reads
    # correctly for a municipality.
    city = town
