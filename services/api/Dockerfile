FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py kanpur.json.gz schema.sql operations.sql ./
ENV APP_ENV=production
USER 65532:65532
CMD ["sh","-c","exec uvicorn main:app --no-access-log --host 0.0.0.0 --port ${PORT:-8000}"]
