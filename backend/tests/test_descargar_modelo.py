import hashlib
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from scripts.descargar_modelo import preparar

URL = "https://ejemplo.test/modelo.zip"


def crear_zip(prefijo=""):
    memoria = io.BytesIO()
    with zipfile.ZipFile(memoria, "w") as paquete:
        paquete.writestr(f"{prefijo}model_card.json", "{}")
        paquete.writestr(f"{prefijo}src/boosting_fraude.py", "")
    return memoria.getvalue()


class PruebasDescargarModelo(unittest.TestCase):
    def setUp(self):
        self.carpeta = Path(self.enterContext(tempfile.TemporaryDirectory())) / "modelo-v1"

    def test_instala_el_zip_suelto_o_dentro_de_una_carpeta(self):
        for prefijo in ("", "modelo-v1/"):
            contenido = crear_zip(prefijo)
            sha = hashlib.sha256(contenido).hexdigest()
            with patch("scripts.descargar_modelo.descargar", return_value=contenido) as descargar:
                preparar(self.carpeta, URL, sha.upper())
                preparar(self.carpeta, URL, sha)
            descargar.assert_called_once()
            self.assertTrue((self.carpeta / "model_card.json").is_file())
            self.assertTrue((self.carpeta / "src" / "boosting_fraude.py").is_file())

    def test_rechaza_un_zip_con_otra_huella(self):
        with patch("scripts.descargar_modelo.descargar", return_value=crear_zip()):
            with self.assertRaisesRegex(ValueError, "no es el esperado"):
                preparar(self.carpeta, URL, "0" * 64)
        self.assertFalse(self.carpeta.exists())

    def test_sin_url_exige_un_modelo_local(self):
        with self.assertRaisesRegex(ValueError, "Falta el modelo"):
            preparar(self.carpeta, "", "")
        self.carpeta.mkdir()
        (self.carpeta / "model_card.json").touch()
        self.assertIn("ya está", preparar(self.carpeta, "", ""))


if __name__ == "__main__":
    unittest.main()
