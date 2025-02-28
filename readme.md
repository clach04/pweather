# pWeather

pWeather is a Pebble weather proxy written in JavaScript.

pWeather currently supports 3 weather apis: Met.no, Open-Meteo and PirateWeather

## Docker Deployment

You can easily deploy pWeather using Docker Compose:

```yaml
services:
  pweather:
    image: registry.gitlab.com/jplexer/pweather:latest
    ports:
      - "9036:9036"
    environment:
      - PORT=9036
      - SOURCE=metno #default, can be also set to "openmeteo" or "PirateWeather"
      - WEATHER_API_KEY=abc #only needed for PirateWeather
    restart: unless-stopped
```

## Use with RWS

**NOTE: Please consider supporting Rebble by purchasing a Rebble Subscription. I made this for people who prefer self-hosting as the official rebble-weather Proxy requires the IBM API**

In order to use pWeather with Rebble Web Services:

1. Go to https://auth.rebble.io/account/
2. Go to the Bottom and click the "I know what I'm doing" button
3. In the text box put in this JSON:
    ```
    {
        "config" : {
 	        "weather": {
 	    	    "url": "http://[root]/api/v1/geocode/$$latitude$$/$$longitude$$/?language=$$language$$&units=$$units$$",
 	    	    "provider_name": "pWeather"
 	        }
        }
    }
    ```
    Replace `[root]` with the host of pWeather
4. Click the OK button
5. Redo the [boot sequence](https://boot.rebble.io)