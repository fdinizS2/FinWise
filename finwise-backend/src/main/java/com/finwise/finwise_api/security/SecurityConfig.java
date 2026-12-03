package com.finwise.finwise_api.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;

/**
 * Regras de acesso da API (RNF02, RI004):
 *  - /api/auth/** (cadastro e login): público;
 *  - /api/bot/**: só com a chave do bot (X-Api-Key);
 *  - todo o resto de /api/**: só com token de login válido.
 *
 * A API não usa sessão nem cookies: cada requisição leva o token. Por isso o CSRF fica desligado.
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private static final String JSON_401 =
            "{\"status\":401,\"erro\":\"Não autenticado\",\"mensagem\":\"Faça login para continuar.\",\"erros\":[\"Faça login para continuar.\"]}";

    @Bean
    public TokenService tokenService(@Value("${finwise.jwt.secret}") String segredo,
                                     @Value("${finwise.jwt.expiracao-horas:24}") long horas) {
        return new TokenService(segredo, Duration.ofHours(horas), Clock.systemUTC());
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /**
     * O login é feito pelo UsuarioService, não pelo formulário do Spring.
     * Este bean só evita que o Spring crie um usuário de teste com senha gerada.
     */
    @Bean
    public UserDetailsService userDetailsService() {
        return username -> { throw new UsernameNotFoundException(username); };
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, TokenService tokens,
                                           @Value("${finwise.bot.api-key:}") String chaveBot) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers("/api/auth/**", "/error").permitAll()
                        .requestMatchers("/api/bot/**").hasRole("BOT")
                        .requestMatchers("/api/**").hasRole("USUARIO")
                        .anyRequest().denyAll())
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((req, res, ex) -> {
                            res.setStatus(HttpStatus.UNAUTHORIZED.value());
                            res.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            res.setCharacterEncoding(StandardCharsets.UTF_8.name());
                            res.getWriter().write(JSON_401);
                        })
                        .accessDeniedHandler((req, res, ex) -> {
                            res.setStatus(HttpStatus.FORBIDDEN.value());
                            res.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            res.setCharacterEncoding(StandardCharsets.UTF_8.name());
                            res.getWriter().write("{\"status\":403,\"erro\":\"Acesso negado\",\"mensagem\":\"Você não tem acesso a este recurso.\",\"erros\":[\"Você não tem acesso a este recurso.\"]}");
                        }))
                .addFilterBefore(new BotApiKeyFilter(chaveBot), UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(new JwtAuthFilter(tokens), UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    /** Quais sites (front-end) podem chamar a API pelo navegador. */
    @Bean
    public CorsConfigurationSource corsConfigurationSource(@Value("${finwise.cors.origens}") String origens) {
        CorsConfiguration cfg = new CorsConfiguration();
        cfg.setAllowedOrigins(Arrays.stream(origens.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList());
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cfg.setAllowedHeaders(List.of("Authorization", "Content-Type", BotApiKeyFilter.CABECALHO));
        cfg.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource fonte = new UrlBasedCorsConfigurationSource();
        fonte.registerCorsConfiguration("/api/**", cfg);
        return fonte;
    }
}
