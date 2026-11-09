package am.polylink.auth;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;

class RegistrationLanguageTests {
    @Test
    void omittedLanguageIsCompatibleAndOnlyArmenianAndEnglishAreAccepted() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            var derivation = new AuthDtos.Derivation("PLK1", "A".repeat(22), 2, 67108864);
            for (var language : new String[] {null, "hy", "en", "ru", "", "en-US"}) {
                var request =
                        new AuthDtos.Registration(
                                "test@polytechnic.am",
                                "Test",
                                "Member",
                                "A".repeat(43),
                                derivation,
                                "graduate",
                                language);
                assertThat(validator.validate(request).isEmpty())
                        .as("registration language %s", language)
                        .isEqualTo(
                                language == null || language.equals("hy") || language.equals("en"));
            }
        }
    }
}
