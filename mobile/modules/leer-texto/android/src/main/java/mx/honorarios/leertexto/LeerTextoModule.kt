package mx.honorarios.leertexto

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Lee el texto impreso de una foto dentro del teléfono (ML Kit). La foto no se envía a ningún lado. */
class LeerTextoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LeerTexto")

    AsyncFunction("leer") { uri: String, promise: Promise ->
      val contexto = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val imagen = InputImage.fromFilePath(contexto, Uri.parse(uri))
      val lector = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      lector.process(imagen)
        .addOnSuccessListener { r ->
          promise.resolve(r.textBlocks.flatMap { it.lines }.mapNotNull { l ->
            // Esquinas del renglón: arriba izq., arriba der., abajo der., abajo izq. (siguen la inclinación del texto).
            val c = l.cornerPoints ?: return@mapNotNull null
            mapOf(
              "t" to l.text,
              "x" to (c[0].x + c[3].x) / 2.0,
              "y" to (c[0].y + c[3].y) / 2.0,
              "h" to Math.hypot((c[3].x - c[0].x).toDouble(), (c[3].y - c[0].y).toDouble()),
              "a" to l.angle.toDouble()
            )
          })
        }
        .addOnFailureListener { e -> promise.reject(CodedException("No se pudo leer la foto", e)) }
        .addOnCompleteListener { lector.close() }
    }
  }
}
