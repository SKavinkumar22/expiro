import swaggerUi from "swagger-ui-express";
import helmet from "helmet";

import openapi from "../../docs/openapi.js";
import { env } from "./env.js";

const swaggerSecurity = helmet.contentSecurityPolicy({
    useDefaults: false,

    directives: {
        defaultSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        fontSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"]
    }
});

export function configureSwagger(app) {

    if (env.NODE_ENV === "production") {
        return;
    }

    app.get("/api-docs.json", (req, res) => {
        res.setHeader("Cache-Control", "no-store");
        res.json(openapi);
    });

    app.use(
        "/api-docs",
        swaggerSecurity,

        (req, res, next) => {
            res.setHeader("Cache-Control", "no-store");
            next();
        },

        swaggerUi.serve,

        swaggerUi.setup(openapi, {
            customSiteTitle: "Expiro API Documentation",

            swaggerOptions: {
                persistAuthorization: false,
                displayRequestDuration: true,
                docExpansion: "none",
                filter: true,
                tryItOutEnabled: false,
                validatorUrl: null
            },

            customCss: `
                .swagger-ui .topbar {
                    background-color: #0f172a;
                }

                .swagger-ui .info .title {
                    color: #0f172a;
                }

                .swagger-ui .scheme-container {
                    box-shadow: none;
                    border-bottom: 1px solid #e2e8f0;
                }
            `
        })
    );
}