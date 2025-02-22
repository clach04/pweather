const { calculateHeatIndex, calculateWindChill, getWeatherIconMetNo, getCardinalDirection, getUVDescription, celsiusToFahrenheit } = require('../utils')
const axios = require('axios');

const { find } = require('geo-tz')
const moment = require('moment-timezone');

const debug = false; // if true, will add development-specific strings
var weatherProvider = (debug) ? "met.no DEV" : "met.no"

var json;

function setJson(JSON) {
    json = JSON;
}

module.exports = {
    getJSON: async function (latitude, longitude, units, language) {
        return await getJson(latitude, longitude, units, language);
    },
}

async function getJson(latitude, longitude, units, language) {
    // Map our units to the conversions needed later
    // met.no supplies temperature in Celsius, wind speed in m/s, pressure in hPa
    await axios.get(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${latitude}&lon=${longitude}`, {
        headers: {
            "User-Agent": "pWeather/1.0.0 gitlab.com/jplexer/pweather"
        }
    })
    .then(async (response) => {
        const forecastData = response.data;
        const timeseries = forecastData.properties.timeseries;
        // Generate current conditions and forecast based on met.no timeseries
        const conditions = generateConditions(latitude, longitude, units, language, timeseries);
        const forecast = await generateForecast(latitude, longitude, units, language, timeseries);
    
        setJson({
            "conditions": {
                "data": conditions,
                "errors": false
            },
            "fcstdaily7": {
                "data": forecast,
                "errors": false
            },
            "metadata": {
                "transaction_id": Math.floor(Date.now() / 1000).toString(),
                "version": 2
            }
        });
    })
    .catch((error) => {
        console.log(error);
        throw error;
    });

    return json;
}

maxTemp = 0;
minTemp = 0;

function generateConditions(latitude, longitude, units, language, timeseries) {
    // Use the first timeseries element for current conditions.
    let currentTimeEntry = timeseries[0];
    let details = currentTimeEntry.data.instant.details;
    let summary = "";
    let symbol = 0;
    if (currentTimeEntry.data.next_1_hours && currentTimeEntry.data.next_1_hours.summary) {
        summary = getReadableSymbolText(currentTimeEntry.data.next_1_hours.summary.symbol_code);
        symbol = getWeatherIconMetNo(currentTimeEntry.data.next_1_hours.summary.symbol_code);
    }
    // Adjust temperature if needed
    let temp = Math.round(details.air_temperature);
    if(units === 'e' || units === 'h'){
        temp = Math.round(celsiusToFahrenheit(temp));
    }
    // Use current timestamp from the API time field (in ISO format)
    let obsTime = moment(currentTimeEntry.time).unix();
    let localdate = new Date();

    let currentTimeUnix = moment(currentTimeEntry.time).unix();
    let endTimeUnix = currentTimeUnix + (24 * 3600);

    maxTemp = details.air_temperature;
    minTemp = details.air_temperature;

    for (let entry of timeseries) {
        let entryUnix = moment(entry.time).unix();
        if (entryUnix >= currentTimeUnix && entryUnix < endTimeUnix) {
            let t = entry.data.instant.details.air_temperature;
            if(units === 'e' || units === 'h'){
                t = celsiusToFahrenheit(t);
            }
            if (t > maxTemp) {
                maxTemp = t;
            }
            if (t < minTemp) {
                minTemp = t;
            }
        }
    }

    let weathercaseContent = {
        "feels_like": temp, // met.no does not provide an apparent temperature directly
        "temp": temp,
        "temp_max_24hour": Math.round(maxTemp),
        "temp_min_24hour": Math.round(minTemp),
    };

    // Day indicator: Check if current time is between sunrise and sunset.
    // As met.no does not directly supply sunrise/sunset in the instant data,
    // here we use simplistic defaults. Adjust as needed.
    // We do get sunrise/sunset times from the sunrise-sunset API for the forecast.
    // But here it doesnt matter.
    let dayInd = "D";
    
    return {
        "metadata": {
            "expire_time_gmt": obsTime + 600,
            "language": language,
            "latitude": +latitude,
            "longitude": +longitude,
            "status_code": 200,
            "transaction_id": "lol!",
            "units": units,
            "version": "1"
        },
        "observation": {
            "class": "observation",
            "day_ind": dayInd,
            "dow": daysOfWeek(localdate.getDay()),
            "expire_time_gmt": obsTime + 600,
            "icon_code": symbol,
            "icon_extd": symbol * 100,
            [unitsToWeatherCase(units)]: weathercaseContent,
            "obs_time": obsTime,
            "phrase_12char": summary,
            "phrase_22char": summary,
            "phrase_32char": summary,
        }
    };
}

async function generateForecast(latitude, longitude, units, language, timeseries) {
    // Define current observation from timeseries[0].
    const currentTimeEntry = timeseries[0];
    
    // Group timeseries by local date
    let forecastDays = {};
    const timeZone = find(latitude, longitude)[0];
    timeseries.forEach(entry => {
        let localTime = moment(entry.time).tz(timeZone);
        let dateKey = localTime.format('YYYY-MM-DD');
        if (!forecastDays[dateKey]) forecastDays[dateKey] = [];
        forecastDays[dateKey].push(entry);
    });

    // Determine current local date from current observation.
    const currentDate = moment(currentTimeEntry.time).tz(timeZone).format('YYYY-MM-DD');

    // For each day, choose the forecast closest to 12:00 for day and closest to 00:00 for night.
    let forecasts = [];
    for (const date of Object.keys(forecastDays)) {
        const dayEntries = forecastDays[date];
        let dayEntry = findClosestHour(dayEntries, 12);
        let nightEntry = findClosestHour(dayEntries, 0);
        if (dayEntry && nightEntry) {
            // Extract details for day and night parts.
            let dayDetails = dayEntry.data.instant.details;
            let nightDetails = nightEntry.data.instant.details;
            
            let dayTemp = Math.round(dayDetails.air_temperature);
            let nightTemp = Math.round(nightDetails.air_temperature);
            if(units === 'e' || units === 'h'){
                dayTemp = Math.round(celsiusToFahrenheit(dayTemp));
                nightTemp = Math.round(celsiusToFahrenheit(nightTemp));
            }
            let daySymbol = 0, nightSymbol = 0;
            let daySummary = "", nightSummary = "";
            if(dayEntry.data.next_1_hours && dayEntry.data.next_1_hours.summary) {
                daySymbol = getWeatherIconMetNo(dayEntry.data.next_1_hours.summary.symbol_code, true);
                daySummary = getReadableSymbolText(dayEntry.data.next_1_hours.summary.symbol_code);
            }
            if(nightEntry.data.next_1_hours && nightEntry.data.next_1_hours.summary) {
                nightSymbol = getWeatherIconMetNo(nightEntry.data.next_1_hours.summary.symbol_code, false);
                nightSummary = getReadableSymbolText(nightEntry.data.next_1_hours.summary.symbol_code);
            }
            if (daySymbol === 0 && daySummary === "" && dayEntry.data.next_6_hours && dayEntry.data.next_6_hours.summary) {
                daySymbol = getWeatherIconMetNo(dayEntry.data.next_6_hours.summary.symbol_code, true);
                daySummary = getReadableSymbolText(dayEntry.data.next_6_hours.summary.symbol_code);
            }
            if (nightSymbol === 0 && nightSummary === "" && nightEntry.data.next_6_hours && nightEntry.data.next_6_hours.summary) {
                nightSymbol = getWeatherIconMetNo(nightEntry.data.next_6_hours.summary.symbol_code, false);
                nightSummary = getReadableSymbolText(nightEntry.data.next_6_hours.summary.symbol_code);
            }

            // Get sunrise and sunset times from the sunrise-sunset API
            const sunData = await getSunriseSunset(latitude, longitude, date, timeZone);
            let local_sunrise = sunData.sunrise;
            let local_sunset = sunData.sunset;
            
            let valid_local = moment(date + "T12:00:00").tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ').replace(/(\d{2}):(\d{2})$/, '$1$2');

            // If the forecast date is today, recalculate the max and min temperatures.
            let forecastMax = dayTemp;
            let forecastMin = nightTemp;
            if (moment(date, 'YYYY-MM-DD').isSame(currentDate, 'day')) {
                forecastMax = Math.round(maxTemp);
                forecastMin = Math.round(minTemp);
            }

            var daypart = {
                "alt_daypart_name": moment(date).format('dddd'),
                "day_ind": "D",
                "daypart_name": moment(date).format('dddd'),
                "fcst_valid": moment(dayEntry.time).unix() * 1000,
                "fcst_valid_local": local_sunrise,
                "golf_category": "boring sports",
                "icon_code": daySymbol,
                "icon_extd": daySymbol * 100,
                "long_daypart_name": moment(date).format('dddd'),
                "narrative": `${daySummary}: High of ${forecastMax}${units === 'm' ? 'C' : 'F'}. Winds ${getCardinalDirection(dayDetails.wind_from_direction)} at ${dayDetails.wind_speed}. Powered by ${weatherProvider}`,
                "phrase_12char": daySummary,
                "phrase_22char": daySummary,
                "phrase_32char": daySummary,
                "temp": dayTemp,
                "temp_phrase": "High " + forecastMax + (units === 'm' ? "C" : "F"),
            };

            var nightpart = {
                "alt_daypart_name": moment(date).format('dddd') + " Night",
                "day_ind": "N",
                "daypart_name": moment(date).format('dddd') + " Night",
                "fcst_valid": moment(nightEntry.time).unix() * 1000,
                "fcst_valid_local": local_sunset,
                "golf_category": "boring sports",
                "icon_code": nightSymbol,
                "icon_extd": nightSymbol * 100,
                "long_daypart_name": moment(date).format('dddd') + " Night",
                "narrative": `${nightSummary}: Low of ${forecastMin}${units === 'm' ? 'C' : 'F'}. Winds ${getCardinalDirection(nightDetails.wind_from_direction)} at ${nightDetails.wind_speed}. Powered by ${weatherProvider}`,
                "phrase_12char": nightSummary,
                "phrase_22char": nightSummary,
                "phrase_32char": nightSummary,
                "temp": nightTemp,
                "temp_phrase": "Low " + forecastMin + (units === 'm' ? "C" : "F"),
            };

            forecasts.push({
                'class': 'fod_long_range_daily',
                'day': daypart,
                'dow': moment(date).format('dddd'),
                // Using the day forecast time plus 24 hours for expiration:
                'expire_time_gmt': moment(date + "T12:00:00").unix() + 86400,
                'fcst_valid': moment(dayEntry.time).unix() + 25200,
                'fcst_valid_local': valid_local,
                'max_temp': forecastMax,
                'min_temp': forecastMin,
                'night': nightpart,
                'sunrise': local_sunrise,
                'sunset': local_sunset,
            });
        }
    }
    
    return { forecasts: forecasts };
}

async function getSunriseSunset(latitude, longitude, date, timeZone) {
    // Call the sunrise-sunset API; use formatted=0 to get ISO 8601 times in UTC.
    const url = `https://api.sunrise-sunset.org/json?lat=${latitude}&lng=${longitude}&date=${date}&formatted=0`;
    try {
        const response = await axios.get(url);
        const results = response.data.results;
        // Convert UTC times to local based on the provided timezone.
        const sunriseLocal = moment.utc(results.sunrise).tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ').replace(/(\d{2}):(\d{2})$/, '$1$2');
        const sunsetLocal = moment.utc(results.sunset).tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ').replace(/(\d{2}):(\d{2})$/, '$1$2');
        return { sunrise: sunriseLocal, sunset: sunsetLocal };
    } catch (error) {
        console.log("Error fetching sunrise/sunset data:", error);
        // Fallback to default times if API call fails.
        const fallbackSunrise = moment(date + "T06:00:00").tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ').replace(/(\d{2}):(\d{2})$/, '$1$2');
        const fallbackSunset = moment(date + "T18:00:00").tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ').replace(/(\d{2}):(\d{2})$/, '$1$2');
        return { sunrise: fallbackSunrise, sunset: fallbackSunset };
    }
}

function findClosestHour(entries, targetHour) {
    let selected = null;
    let minDiff = Number.MAX_VALUE;
    entries.forEach(entry => {
        let hr = moment(entry.time).hour();
        let diff = Math.abs(hr - targetHour);
        if(diff < minDiff) {
            minDiff = diff;
            selected = entry;
        }
    });
    return selected;
}

function daysOfWeek(dayIndex) {
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return days[dayIndex];
}

function unitsToWeatherCase(units) {
    switch(units) {
        case 'm':
            return "metric";
        case 'h':
            return "uk_hybrid";
        case 'e':
            return "imperial";
        default:
            return "metric";
    }
}

function getReadableSymbolText(symbolCode) {
    if (!symbolCode) return;
    switch (symbolCode.toLowerCase()) {
        // Clear sky / Fair
        case 'clearsky':
        case 'clearsky_day':
        case 'clearsky_night':
        case 'clearsky_polartwilight':
            return "Clear sky";
        case 'fair':
        case 'fair_day':
        case 'fair_night':
        case 'fair_polartwilight':
            return "Fair";
        // Partly cloudy / Cloudy
        case 'partlycloudy':
        case 'partlycloudy_day':
        case 'partlycloudy_night':
        case 'partlycloudy_polartwilight':
            return "Partly cloudy";
        case 'cloudy':
            return "Cloudy";
        // Rain showers (without thunder)
        case 'lightrainshowers':
        case 'lightrainshowers_day':
        case 'lightrainshowers_night':
        case 'lightrainshowers_polartwilight':
            return "Light rain showers";
        case 'rainshowers':
        case 'rainshowers_day':
        case 'rainshowers_night':
        case 'rainshowers_polartwilight':
            return "Rain showers";
        case 'heavyrainshowers':
            return "Heavy rain showers";
        // Rain showers with thunder
        case 'lightrainshowersandthunder':
        case 'lightrainshowersandthunder_day':
        case 'lightrainshowersandthunder_night':
        case 'lightrainshowersandthunder_polartwilight':
            return "Light rain showers and thunder";
        case 'rainshowersandthunder':
        case 'rainshowersandthunder_day':
        case 'rainshowersandthunder_night':
        case 'rainshowersandthunder_polartwilight':
            return "Rain showers and thunder";
        case 'heavyrainshowersandthunder':
        case 'heavyrainshowersandthunder_day':
        case 'heavyrainshowersandthunder_night':
        case 'heavyrainshowersandthunder_polartwilight':
            return "Heavy rain showers and thunder";
        // Rain (steady)
        case 'lightrain':
            return "Light rain";
        case 'rain':
            return "Rain";
        case 'heavyrain':
            return "Heavy rain";
        // Rain with thunder
        case 'lightrainandthunder':
            return "Light rain and thunder";
        case 'rainandthunder':
            return "Rain and thunder";
        case 'heavyrainandthunder':
            return "Heavy rain and thunder";
        // Sleet showers (without thunder)
        case 'lightsleetshowers':
        case 'lightsleetshowers_day':
        case 'lightsleetshowers_night':
        case 'lightsleetshowers_polartwilight':
            return "Light sleet showers";
        case 'sleetshowers':
        case 'sleetshowers_day':
        case 'sleetshowers_night':
        case 'sleetshowers_polartwilight':
            return "Sleet showers";
        case 'heavysleetshowers':
        case 'heavysleetshowers_day':
        case 'heavysleetshowers_night':
        case 'heavysleetshowers_polartwilight':
            return "Heavy sleet showers";
        // Sleet showers with thunder
        case 'lightssleetshowersandthunder':
        case 'lightssleetshowersandthunder_day':
        case 'lightssleetshowersandthunder_night':
        case 'lightssleetshowersandthunder_polartwilight':
            return "Light sleet showers and thunder";
        case 'sleetshowersandthunder':
        case 'sleetshowersandthunder_day':
        case 'sleetshowersandthunder_night':
        case 'sleetshowersandthunder_polartwilight':
            return "Sleet showers and thunder";
        case 'heavysleetshowersandthunder':
        case 'heavysleetshowersandthunder_day':
        case 'heavysleetshowersandthunder_night':
        case 'heavysleetshowersandthunder_polartwilight':
            return "Heavy sleet showers and thunder";
        // Sleet (steady)
        case 'lightsleet':
            return "Light sleet";
        case 'sleet':
            return "Sleet";
        case 'heavysleet':
            return "Heavy sleet";
        // Sleet with thunder
        case 'lightsleetandthunder':
            return "Light sleet and thunder";
        case 'sleetandthunder':
            return "Sleet and thunder";
        case 'heavysleetandthunder':
            return "Heavy sleet and thunder";
        // Snow showers (without thunder)
        case 'lightsnowshowers':
        case 'lightsnowshowers_day':
        case 'lightsnowshowers_night':
        case 'lightsnowshowers_polartwilight':
            return "Light snow showers";
        case 'snowshowers':
        case 'snowshowers_day':
        case 'snowshowers_night':
        case 'snowshowers_polartwilight':
            return "Snow showers";
        case 'heavysnowshowers':
        case 'heavysnowshowers_day':
        case 'heavysnowshowers_night':
        case 'heavysnowshowers_polartwilight':
            return "Heavy snow showers";
        // Snow showers with thunder
        case 'lightssnowshowersandthunder':
        case 'lightssnowshowersandthunder_day':
        case 'lightssnowshowersandthunder_night':
        case 'lightssnowshowersandthunder_polartwilight':
            return "Light snow showers and thunder";
        case 'snowshowersandthunder':
        case 'snowshowersandthunder_day':
        case 'snowshowersandthunder_night':
        case 'snowshowersandthunder_polartwilight':
            return "Snow showers and thunder";
        case 'heavysnowshowersandthunder':
        case 'heavysnowshowersandthunder_day':
        case 'heavysnowshowersandthunder_night':
        case 'heavysnowshowersandthunder_polartwilight':
            return "Heavy snow showers and thunder";
        // Snow (steady)
        case 'lightsnow':
            return "Light snow";
        case 'snow':
            return "Snow";
        case 'heavysnow':
            return "Heavy snow";
        // Snow with thunder
        case 'lightsnowandthunder':
            return "Light snow and thunder";
        case 'snowandthunder':
            return "Snow and thunder";
        case 'heavysnowandthunder':
            return "Heavy snow and thunder";
        // Fog
        case 'fog':
            return "Fog";
        default:
            return "Unknown weather condition";
    }
}