// **********************************************************************
//                            Project Nitro
//                        ---------------------
//
//  File        : Preferences.cpp
//  Description : Games preferences
//  Author      : Guillaume Delhumeau <guillaume.delhumeau@gmail.com>
//  License     : GNU General Public License 3
//
// **********************************************************************

#include "Preferences.h"

/************************************************************************/
/* Global instance                                                      */
/************************************************************************/
Preferences g_preferences;

/************************************************************************/
/* Constructor                                                          */
/************************************************************************/
Preferences::Preferences()
{
	render_target = OPENGL_1;
	fullscreen = false;
	max_framerate = 800;
}

/************************************************************************/
/* Write preferences into file                                          */
/************************************************************************/
void Preferences::write()
{

}
