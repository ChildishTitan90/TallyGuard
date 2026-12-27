"""Distancias aproximadas. El dataset no trae coordenadas, así que se usa un punto por estado y por país."""

from math import asin, cos, radians, sin, sqrt

# Centro aproximado del estado donde vive el cliente.
ESTADOS = {
    "AL": (32.8, -86.8), "AR": (34.8, -92.4), "AZ": (34.3, -111.7), "CA": (37.2, -119.3), "CO": (39.0, -105.5),
    "CT": (41.6, -72.7), "FL": (28.6, -82.4), "GA": (32.6, -83.4), "HI": (20.3, -156.4), "IA": (42.0, -93.5),
    "ID": (44.4, -114.6), "IL": (40.0, -89.2), "IN": (39.9, -86.3), "KS": (38.5, -98.4), "KY": (37.5, -85.3),
    "LA": (31.1, -92.0), "MA": (42.3, -71.8), "MD": (39.0, -76.8), "MI": (44.3, -85.4), "MN": (46.3, -94.3),
    "MO": (38.4, -92.5), "MS": (32.7, -89.7), "NC": (35.6, -79.4), "NE": (41.5, -99.8), "NJ": (40.2, -74.7),
    "NM": (34.4, -106.1), "NV": (39.3, -116.6), "NY": (42.9, -75.5), "OH": (40.3, -82.8), "OK": (35.6, -97.5),
    "OR": (43.9, -120.6), "PA": (40.9, -77.8), "SC": (33.9, -80.9), "TN": (35.9, -86.4), "TX": (31.5, -99.3),
    "UT": (39.3, -111.7), "VA": (37.5, -78.9), "WA": (47.4, -120.5), "WI": (44.6, -90.0), "WV": (38.6, -80.6),
}
# Capital de cada país. Estados Unidos no está porque es el país de todos los clientes.
PAISES = {
    "Australia": (-35.28, 149.13), "Brazil": (-15.79, -47.88), "Canada": (45.42, -75.70), "China": (39.90, 116.41),
    "France": (48.86, 2.35), "Germany": (52.52, 13.41), "India": (28.61, 77.21), "Italy": (41.90, 12.50),
    "Japan": (35.68, 139.69), "Mexico": (19.43, -99.13), "Netherlands": (52.37, 4.90), "Nigeria": (9.06, 7.49),
    "Romania": (44.43, 26.10), "Russia": (55.76, 37.62), "South Africa": (-25.75, 28.19),
    "South Korea": (37.57, 126.98), "Spain": (40.42, -3.70), "UAE": (24.45, 54.38), "UK": (51.51, -0.13),
}
PAIS_CLIENTES = "USA"
# Los cuatro países que el dataset marca en high_risk_country.
ALTO_RIESGO = {"China", "Nigeria", "Romania", "Russia"}


def km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Distancia en línea recta sobre la Tierra (fórmula del haversine)."""
    la1, lo1, la2, lo2 = map(radians, (*a, *b))
    h = sin((la2 - la1) / 2) ** 2 + cos(la1) * cos(la2) * sin((lo2 - lo1) / 2) ** 2
    return round(2 * 6371 * asin(sqrt(h)), 1)


def punto(pais: str, estado: str) -> tuple[float, float]:
    """Dónde ocurrió la compra: el estado del cliente si fue en su país, o la capital del otro país."""
    return ESTADOS[estado] if pais == PAIS_CLIENTES else PAISES[pais]
