const {calculateHeatIndex, calculateWindChill, getWeatherIcon, getCardinalDirection, getUVDescription} = require('../utils')
const axios = require('axios');

const { find } = require('geo-tz')
const moment = require('moment-timezone');

const apiKey = process.env.WEATHER_API_KEY;

const debug = false; //if true, will add specific strings so that I can tell if the development server is working. also logs every request
var weatherProvider = (debug) ? "PirateWeather DEV" : "PirateWeather"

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
    console.log("aaa")
    var apiUnits

    switch (units) {
        case 'm':
            apiUnits = 'ca';
            break;
        case 'h':
            apiUnits = 'uk';
            break;
        case 'e':
            apiUnits = 'us';
            break;
        default:
            apiUnits = 'ca';
            break;
    }

    await axios.get(`https://api.pirateweather.net/forecast/${apiKey}/${latitude},${longitude}?units=${apiUnits}`)
    .then((response) => {
        var weather = response.data;
        var conditions = generateConditions(latitude, longitude, units, language, weather);
        var forecast = generateForecast(latitude, longitude, units, language, weather);

        setJson({
            "conditions":{
                "data": conditions,
                "errors": false
            },
            "fcstdaily7":{
                "data": forecast,
                "errors": false
            },
            "metadata": {
                "transaction_id": Math.floor(Date.now() / 1000).toString(),
                "version": 2
            }
        })

    })
    .catch((error) => {
        //console.error(error);
        console.log("got an error")
        throw error;
    });

    console.log(json)
    return json;
}

function generateConditions(latitude, longitude, units, language, weather) {

    const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const localdate = new Date();
    const weatherToday = weather.daily.data[0];

    var sunriseTime = weatherToday.sunriseTime;
    var sunsetTime = weatherToday.sunsetTime;
    var currentTime = weather.currently.time;

    var isDay = currentTime >= sunriseTime && currentTime < sunsetTime;
    var dayInd = isDay ? "D" : "N";

    var weathercase;

    switch (units) {
        case 'm':
            weathercase = "metric";
            break;
        case 'h':
            weathercase = "uk_hybrid";
            break;
        case 'e':
            weathercase = "imperial";
            break;
        default:
            weathercase = "metric";
            break;
    }

    var weathercaseContent ={
            "altimeter": weather.currently.pressure, //altimeter
            //"ceiling": 5000, //not available, send placeholder
            "dewpt": Math.round(weather.currently.dewPoint),
            "feels_like": Math.round(weather.currently.apparentTemperature),
            "gust": Math.round(weather.currently.windGust),
            "hi": Math.round(calculateHeatIndex(weather.currently.temperature, weather.currently.humidity * 100)), //heat index
            //"mslp": 1011, //mean sea level pressure, not needed
            //"pchange": -1.69, //pressure change, not needed
            "precip_1hour": Math.round(weather.currently.precipIntensity * 100) / 100, //precipitation
            "precip_24hour": Math.round(weatherToday.precipIntensityMax * 100) / 100, //precipitation
            "precip_6hour": Math.round(weather.hourly.data[5].precipIntensity* 100) / 100, //precipitation
            "rh": weather.currently.humidity * 100, //relative humidity
            //"snow_1hour": 0, //snow not provided, its just never snowing
            //"snow_24hour": 0, //snow not provided, its just never snowing
            //"snow_6hour": 0, //snow not provided, its just never snowing
            "temp": Math.round(weather.currently.temperature),
            //"temp_change_24hour": 2, //temperature change in 24 hours
            "temp_max_24hour": Math.round(weatherToday.temperatureHigh),
            "temp_min_24hour": Math.round(weatherToday.temperatureLow),
            "vis": weather.currently.visibility,
            "wc": Math.round(calculateWindChill(weather.currently.temperature, weather.currently.windSpeed)), //wind chill
            "wspd": Math.round(weather.currently.windSpeed) //wind speed
          }

    var conditions = {"metadata": {
        "expire_time_gmt": weather.currently.time + 600,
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
        "clds": weather.currently.summary,
        "day_ind": dayInd,
        "dow": daysOfWeek[localdate.getDay()],
        "expire_time_gmt": weather.currently.time + 600,
        "icon_code": getWeatherIcon(weather.currently.icon),
        "icon_extd": getWeatherIcon(weather.currently.icon) * 100,
        [weathercase]: weathercaseContent,
        //"obs_qualifier_code": null,
        //"obs_qualifier_severity": null,
        "obs_time": weather.currently.time,
        "phrase_12char": weather.currently.summary,
        "phrase_22char": weather.currently.summary,
        "phrase_32char": weather.currently.summary,
        //"ptend_code": 2, //pressure tendency code
        //"ptend_desc": "Falling", //pressure tendency description
        "uv_desc": getUVDescription(Math.round(weather.currently.uvIndex)),
        "uv_index": Math.round(weather.currently.uvIndex),
        "wdir": weather.currently.windBearing, //wind direction, just use 220 for now
        "wdir_cardinal": getCardinalDirection(weather.currently.windBearing) //wind direction cardinal, just use SW for now
      }
    }

    return conditions;
}

function generateForecast(latitude, longitude, units, language, weather) {
    var forecasts = [];

    const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    for (const day of weather.daily.data) {
        var valid = new Date(day.time * 1000 + (25200 * 1000));
        var valid_night = new Date(day.time * 1000 + (25200 * 1000) + (43200 * 1000));
        var expirationTime = day["time"] + 25200 + 86400;
        var weatherunit

        var timeZone = find(latitude, longitude)[0];

        function formatDate(date, timeZone) {
            const formattedDate = moment(date).tz(timeZone).format('YYYY-MM-DDTHH:mm:ssZ');
            return formattedDate.replace(/(\d{2}):(\d{2})$/, '$1$2');
        }

        var valid_local = formatDate(valid, timeZone);
        var valid_night_local = formatDate(valid_night, timeZone);
        var local_sunrise = formatDate(new Date(day.sunriseTime * 1000), timeZone);
        var local_sunset = formatDate(new Date(day.sunsetTime * 1000), timeZone);

        switch (units) {
            case 'm':
                weatherunit = "C";
                break;
            case 'h':
                weatherunit = "F";
                break;
            case 'e':
                weatherunit = "F";
                break;
            default:
                weatherunit = "C";
                break;
        }

        var daypart = {
            "alt_daypart_name": daysOfWeek[valid.getDay()],
            "clds": day["cloudCover"] * 100,
            "day_ind": "D",
            "daypart_name": daysOfWeek[valid.getDay()],
            "fcst_valid": day.sunriseTime * 1000,
            "fcst_valid_local": local_sunrise,
            "golf_category": "boring sports",
            "hi": Math.round(calculateHeatIndex(day.temperatureHigh, day.humidity * 100)),
            "icon_code": getWeatherIcon(day.icon, true),
            "icon_extd": getWeatherIcon(day.icon, true) * 100,
            "long_daypart_name": daysOfWeek[valid.getDay()],
            "narrative": `${day.summary}. High of ${day.temperatureHigh}${weatherunit}. Winds ${getCardinalDirection(day["windBearing"])} at ${day["windSpeed"]}. Powered by ${weatherProvider}`,
            "phrase_12char": day.summary,
            "phrase_22char": day.summary,
            "phrase_32char": day.summary,
            "pop": day.precipProbability * 100,
            "precip_type": "rain",
            "qpf": Math.round(day.precipAccumulation * 100) / 100,
            "qualifier": "Cool.",
            "qualifier_code": "Q5053",
            "rh": day.humidity * 100,
            "shortcast": day.summary,
            "snow_qpf": 0,
            "snow_range": "",
            "temp": Math.round(day["temperatureHigh"]),
            "temp_phrase": "High " + day["temperatureHigh"] + weatherunit,
            "thunder_enum": 0,
            "thunder_enum_phrase": "No thunder",
            "uv_desc": getUVDescription(Math.round(day["uvIndex"])),
            "uv_index": Math.round(day["uvIndex"]),
            "uv_index_raw": Math.round(day["uvIndex"]),
            "wc": Math.round(calculateWindChill(day.temperatureHigh, day.windSpeed)),
            "wdir": Math.round(day["windBearing"]),
            "wdir_cardinal": getCardinalDirection(day["windBearing"]),
            "wind_phrase": "Winds " + getCardinalDirection(day["windBearing"]) + " at " + day["windSpeed"],
            "wspd": Math.round(day["windSpeed"])
        }

        var nightpart = {
            "alt_daypart_name": daysOfWeek[valid.getDay()] + " Night",
            "clds": day["cloudCover"] * 100,
            "day_ind": "N",
            "daypart_name": daysOfWeek[valid.getDay()] + " Night",
            "fcst_valid": day.sunsetTime * 1000,
            "fcst_valid_local": local_sunset,
            "golf_category": "boring sports",
            "hi": Math.round(calculateHeatIndex(day.temperatureLow, day.humidity * 100)),
            "icon_code": getWeatherIcon(day.icon, false),
            "icon_extd": getWeatherIcon(day.icon, false) * 100,
            "long_daypart_name": daysOfWeek[valid.getDay()] + " Night",
            "narrative": `${day.summary}. Low of ${day.temperatureLow}${weatherunit}. Winds ${getCardinalDirection(day["windBearing"])} at ${day["windSpeed"]}. Powered by ${weatherProvider}`,
            "phrase_12char": day.summary,
            "phrase_22char": day.summary,
            "phrase_32char": day.summary,
            "pop": day.precipProbability * 100,
            "precip_type": "rain",
            "qpf": Math.round(day.precipAccumulation * 100) / 100,
            "qualifier": "Cool.",
            "qualifier_code": "Q5053",
            "rh": day.humidity * 100,
            "shortcast": day.summary,
            "snow_qpf": 0,
            "snow_range": "",
            "temp": Math.round(day["temperatureLow"]),
            "temp_phrase": "Low " + day["temperatureLow"] + weatherunit,
            "thunder_enum": 0,
            "thunder_enum_phrase": "No thunder",
            "uv_desc": "Low",
            "uv_index": 0,
            "uv_index_raw": 0,
            "wc": Math.round(calculateWindChill(day.temperatureLow, day.windSpeed)),
            "wdir": Math.round(day["windBearing"]),
            "wdir_cardinal": getCardinalDirection(day["windBearing"]),
            "wind_phrase": "Winds " + getCardinalDirection(day["windBearing"]) + " at " + day["windSpeed"],
            "wspd": Math.round(day["windSpeed"])
        }

        forecasts.push({
                'class': 'fod_long_range_daily',
                'day': daypart,
                'dow': daysOfWeek[valid.getDay()],
                'expire_time_gmt': expirationTime,
                'fcst_valid': day['time'] + 25200,
                'fcst_valid_local': valid_local,
                'max_temp': Math.round(day['temperatureHigh']),
                'min_temp': Math.round(day['temperatureLow']),
                'night': nightpart,
                'qpf': day['precipAccumulation'] * 100,
                'snow_qpf': 0,
                'sunrise': local_sunrise,
                'sunset': local_sunset,
            })
    }
    return {forecasts: forecasts};
}